"""
app/services/generator.py
--------------------------
Command sanitization engine.

SanitizationEngine validates ansible_args commands before they are
dispatched to target machines.  Any command that matches a destructive
pattern raises SanitizationError, which the caller must handle.
"""

from __future__ import annotations

import re
from typing import FrozenSet


class SanitizationError(ValueError):
    """Raised when a command fails the safety check."""


class SanitizationEngine:
    """
    Validates shell commands that will be executed on audit targets.

    Rules:
    1. Shell metacharacters that enable injection are rejected.
    2. Explicitly dangerous binaries are rejected (blocklist).
    3. Commands not starting with a known-safe prefix are rejected.
    """

    # ── Blocklist: these binaries must never appear in a compliance check ─────
    _BLOCKED_COMMANDS: FrozenSet[str] = frozenset({
        "rm", "rmdir", "shred", "wipefs",
        "mkfs", "fdisk", "parted", "dd",
        "wget", "curl", "nc", "netcat", "ncat",
        "bash", "sh", "zsh", "ksh", "fish",
        "python", "python3", "perl", "ruby", "php",
        "exec", "eval", "source",
        "chmod", "chown", "chattr",
        "useradd", "userdel", "passwd", "sudo", "su",
        "crontab", "at",
        "reboot", "shutdown", "halt", "poweroff",
    })

    # ── Metacharacters that enable injection ──────────────────────────────────
    _METACHAR_RE = re.compile(r"[;&|`$<>{}\\]|\$\(|\${")

    # ── Control / null bytes ──────────────────────────────────────────────────
    _CONTROL_RE = re.compile(r"[\x00-\x08\x0a-\x1f\x7f]")

    # ── Safe command prefixes (read-only operations only) ─────────────────────
    _SAFE_PREFIXES: FrozenSet[str] = frozenset({
        "grep", "awk", "sed -n", "cat ", "head ", "tail ",
        "ls ", "find ", "stat ", "file ",
        "systemctl status", "systemctl is-active", "systemctl is-enabled",
        "ss ", "netstat ", "ps ", "id", "whoami", "hostname", "uname",
        "sshd -T", "sshd -t",
        "auditctl", "ausearch",
        "openssl ", "certutil",
        "rpm -q", "dpkg -l", "dpkg -s", "apt list",
        "firewall-cmd --", "iptables -L", "iptables -S",
        "sestatus", "getenforce", "aa-status",
        "last ", "lastlog", "faillock",
        "getent ", "getfacl",
        "timedatectl", "sysctl ",
        "which ", "type ",
        "echo ",
    })

    def validate_command(self, command: str) -> str:
        """
        Validate *command* and return it unchanged if safe.
        Raises SanitizationError with a descriptive message if unsafe.
        """
        if not command or not command.strip():
            raise SanitizationError("Command must not be empty")

        cmd = command.strip()

        # 1. Null / control byte injection
        if self._CONTROL_RE.search(cmd):
            raise SanitizationError(
                f"Command contains control bytes or null characters: {cmd!r}"
            )

        # 2. Shell metacharacter check
        # Exception: we allow '-' flags and '/' paths.
        # We check for true metacharacters only.
        metachar_match = self._METACHAR_RE.search(cmd)
        if metachar_match:
            raise SanitizationError(
                f"Command contains shell metacharacter "
                f"'{metachar_match.group()}' which enables injection: {cmd!r}"
            )

        # 3. Blocked binary check (word-boundary match)
        cmd_lower = cmd.lower()
        for blocked in self._BLOCKED_COMMANDS:
            if re.search(r"\b" + re.escape(blocked) + r"\b", cmd_lower):
                raise SanitizationError(
                    f"Command contains blocked binary '{blocked}': {cmd!r}"
                )

        # 4. Safe-prefix allowlist
        is_safe = any(
            cmd_lower.startswith(prefix.lower())
            for prefix in self._SAFE_PREFIXES
        )
        if not is_safe:
            raise SanitizationError(
                f"Command does not start with a known-safe prefix: {cmd!r}. "
                "Add it to SanitizationEngine._SAFE_PREFIXES if it is read-only."
            )

        return cmd

    def validate_rule(self, rule: dict) -> dict:
        """
        Validate the ansible_args of a full rule dict.
        Modifies nothing; raises SanitizationError if any arg value is unsafe.
        Returns the rule unchanged if all args are safe.
        """
        args = rule.get("ansible_args", {})
        for key, value in args.items():
            if isinstance(value, str):
                self.validate_command(value)
        return rule
