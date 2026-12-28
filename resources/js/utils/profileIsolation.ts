import { PanelUser } from '../types';

/**
 * Mirror backend User::resolveLocationSlug() so every distinct Prince Edu Hub branch
 * maps to its own unique canonical slug and never leaks across campuses.
 */
export const resolveCanonicalSlug = (text: string = '', id: string = ''): string | null => {
  const t = `${text} ${id}`.toLowerCase().trim();
  if (!t) return null;

  if (t.includes('sainik')) return 'sainik';
  if (t.includes('floreto')) return 'floreto';
  if (t.includes('guest')) return 'guest_house';
  if (t.includes('hospital')) return 'hospital';
  if (t.includes('medical') || t.includes('minauti')) return 'medical';
  if (t.includes('nda') && !t.includes('defence')) return 'nda';
  if (t.includes('defence') || t.includes('pda')) return 'defence';
  if (t.includes('lotus')) {
    if (t.includes('piprali')) return 'lotus_piprali';
    if (t.includes('palwas')) return 'lotus_palwas';
    return 'lotus_academy';
  }
  if (t.includes('rbse') || t.includes('residential')) {
    if (t.includes('piprali')) return 'rbse_piprali';
    if (t.includes('residential')) return 'rbse_residential';
    return 'rbse_palwas';
  }
  if (t.includes('jaipur')) return 'jaipur';
  if (t.includes('prime') || t.includes('rahul')) return 'prime';
  if (t.includes('brainy')) return 'brainy';
  if (t.includes('piprali')) return 'pcp_piprali';
  if (t.includes('college') && !t.includes('medical')) return 'college';
  if (t.includes('academy') && !t.includes('nda') && !t.includes('defence') && !t.includes('lotus')) return 'academy';

  return null;
};

export const isItemAllowedForMember = (
  title: string = '',
  id: string = '',
  user: PanelUser | null
): boolean => {
  if (!user) {
    return false;
  }

  if (user.role === 'admin') {
    return true;
  }

  const assigned = (user.assigned_wing || '').trim();
  const assignedWings = (user.assigned_wings || []).map(w => w.trim()).filter(Boolean);
  const allowedItems = assignedWings.length > 0 ? assignedWings : (assigned ? [assigned] : []);

  const locTitle = title.toLowerCase().trim();
  const locId = id.toLowerCase().trim();
  const cleanLocId = locId.replace(/^(accounts\/[^/]+\/locations\/|locations\/)/, '');

  if (allowedItems.length === 0) {
    return false;
  }

  if (allowedItems.some(i => i === '*' || i.toLowerCase() === 'all')) {
    return true;
  }

  const locationSlug = resolveCanonicalSlug(locTitle, cleanLocId);

  for (const item of allowedItems) {
    const itemLower = item.toLowerCase().trim();
    if (!itemLower) continue;

    const cleanItem = itemLower.replace(/^(accounts\/[^/]+\/locations\/|locations\/)/, '');

    if (locTitle && locTitle === itemLower) return true;
    if (locId && (locId === itemLower || cleanLocId === cleanItem)) return true;

    const assignedSlug = resolveCanonicalSlug(itemLower, cleanItem);
    if (locationSlug !== null && assignedSlug !== null) {
      if (locationSlug === assignedSlug) {
        return true;
      }
      // Strictly disallow cross-branch access when both map to distinct canonical slugs
      continue;
    }

    if (locTitle && (locTitle.includes(itemLower) || itemLower.includes(locTitle))) return true;
  }

  return false;
};
