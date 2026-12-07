const roleNames = { Admin: 'Administrator', Auditor: 'Auditor' };

export function accountIdentity(user, preview) {
  if (preview) return { name: 'Sample workspace', initials: 'SW', role: 'Demo viewer' };

  const email = user?.email || '';
  const handle = email.split('@')[0];
  const words = handle.split(/[._-]+/).filter(Boolean);
  const name = words.map(word => word[0].toUpperCase() + word.slice(1)).join(' ') || 'Workspace member';
  const initials = (words.length > 1 ? words[0][0] + words[1][0] : handle.slice(0, 2)).toUpperCase() || 'WM';
  return { email, name, initials, role: roleNames[user?.role] || user?.role || 'Not assigned' };
}
