from __future__ import annotations
import re
from dataclasses import dataclass, field
from typing import Any, List, Optional

class PolicySyntaxError(Exception):
    pass

class PolicyEvaluationError(Exception):
    pass

class _Missing:
    def __repr__(self):
        return '<missing>'

MISSING = _Missing()
_NOT_A_LITERAL = object()

_COMMENT_RE = re.compile(r'(?<!\\)#.*$')
_PACKAGE_RE = re.compile(r'^package\s+([\w.]+)\s*$')
_RULE_HEAD_RE = re.compile(r'^(?:deny|violation)\s*\[\s*msg\s*\]\s*\{\s*$')
_BLOCK_END_RE = re.compile(r'^\}\s*$')
_ITER_BIND_RE = re.compile(r'^(\w+)\s*:=\s*(.+?)\[_\]\s*$')
_BIND_RE = re.compile(r'^(\w+)\s*:=\s*(.+)$')
_MSG_LITERAL_RE = re.compile(r'^msg\s*:=\s*"((?:[^"\\]|\\.)*)"\s*$')
_COMPARE_RE = re.compile(r'^(.+?)\s*(==|!=|<=|>=|<|>)\s*(.+)$')

@dataclass
class Statement:
    kind: str
    raw: str
    var: Optional[str] = None
    source_expr: Optional[str] = None
    negate: bool = False
    left: Optional[str] = None
    op: Optional[str] = None
    right: Optional[str] = None
    msg_literal: Optional[str] = None

@dataclass
class ParsedPolicy:
    package: Optional[str]
    rules: List[List[Statement]]
    source: str

def _try_literal(token: str):
    token = token.strip()
    if len(token) >= 2 and token[0] == '"' and token[-1] == '"':
        return token[1:-1]
    if token == 'true': return True
    if token == 'false': return False
    if token in ('null', 'none'): return None
    try:
        if re.fullmatch(r'-?\d+', token): return int(token)
        if re.fullmatch(r'-?\d+\.\d+', token): return float(token)
    except ValueError:
        pass
    return _NOT_A_LITERAL

def _resolve_path(expr, env, root):
    tokens = re.findall(r'[A-Za-z_]\w*|\[\d+\]', expr.strip())
    if not tokens: return MISSING
    head = tokens[0]
    cur = root if head == 'input' else env.get(head, MISSING)
    if cur is MISSING: return MISSING
    for tok in tokens[1:]:
        if tok.startswith('['):
            idx = int(tok[1:-1])
            cur = cur[idx] if isinstance(cur, list) and 0 <= idx < len(cur) else MISSING
        else:
            cur = cur.get(tok, MISSING) if isinstance(cur, dict) else MISSING
        if cur is MISSING: return MISSING
    return cur

def _resolve_value(expr, env, root):
    lit = _try_literal(expr)
    return lit if lit is not _NOT_A_LITERAL else _resolve_path(expr, env, root)

def _compare(left, op, right):
    if left is MISSING or right is MISSING: return False
    try:
        if op == '==': return left == right
        if op == '!=': return left != right
        if op == '<': return left < right
        if op == '<=': return left <= right
        if op == '>': return left > right
        if op == '>=': return left >= right
    except TypeError:
        return False

def _parse_statement(line):
    m = _MSG_LITERAL_RE.match(line)
    if m: return Statement(kind='msg', raw=line, msg_literal=m.group(1))
    m = _ITER_BIND_RE.match(line)
    if m: return Statement(kind='iter_bind', raw=line, var=m.group(1), source_expr=m.group(2).strip())
    negate = False
    body = line
    if body.startswith('not '):
        negate = True
        body = body[4:].strip()
    m = _COMPARE_RE.match(body)
    if m: return Statement(kind='condition', raw=line, negate=negate, left=m.group(1).strip(), op=m.group(2), right=m.group(3).strip())
    m = _BIND_RE.match(body)
    if m and not negate: return Statement(kind='bind', raw=line, var=m.group(1), source_expr=m.group(2).strip())
    return Statement(kind='condition', raw=line, negate=negate, left=body.strip(), op=None, right=None)

def parse_policy(source):
    if not source or not source.strip(): raise PolicySyntaxError('Policy source is empty')
    package_name = None
    rules = []
    current = None
    for raw_line in source.splitlines():
        line = _COMMENT_RE.sub('', raw_line).strip()
        if not line or line.startswith('import '): continue
        m = _PACKAGE_RE.match(line)
        if m:
            package_name = m.group(1)
            continue
        if _RULE_HEAD_RE.match(line):
            current = []
            continue
        if _BLOCK_END_RE.match(line):
            if current is None: raise PolicySyntaxError('Closing brace with no open block')
            if any(s.kind == 'msg' for s in current): rules.append(current)
            current = None
            continue
        if current is not None:
            current.append(_parse_statement(line))
    if not rules: raise PolicySyntaxError('No deny/violation rules found')
    return ParsedPolicy(package=package_name, rules=rules, source=source)

def _eval_block(statements, idx, env, root):
    if idx >= len(statements): return []
    stmt = statements[idx]
    if stmt.kind == 'msg': return [stmt.msg_literal or '']
    if stmt.kind == 'iter_bind':
        collection = _resolve_path(stmt.source_expr, env, root)
        if not isinstance(collection, list): return []
        out = []
        for item in collection:
            new_env = dict(env); new_env[stmt.var] = item
            out.extend(_eval_block(statements, idx+1, new_env, root))
        return out
    if stmt.kind == 'bind':
        value = _resolve_path(stmt.source_expr, env, root)
        new_env = dict(env); new_env[stmt.var] = value
        return _eval_block(statements, idx+1, new_env, root)
    if stmt.kind == 'condition':
        if stmt.op is None:
            val = _resolve_value(stmt.left, env, root)
            result = bool(val) and val is not MISSING
        else:
            result = _compare(_resolve_value(stmt.left, env, root), stmt.op, _resolve_value(stmt.right, env, root))
        if stmt.negate: result = not result
        return _eval_block(statements, idx+1, env, root) if result else []
    return []

def evaluate_policy(parsed, input_data):
    messages = []
    for rule_statements in parsed.rules:
        messages.extend(_eval_block(rule_statements, 0, {}, input_data))
    seen = set(); deduped = []
    for m in messages:
        if m not in seen: seen.add(m); deduped.append(m)
    return deduped

def normalize_input_documents(documents):
    if len(documents) == 1 and isinstance(documents[0], dict):
        data = dict(documents[0])
        data.setdefault('documents', documents)
        return data
    return {'documents': documents}