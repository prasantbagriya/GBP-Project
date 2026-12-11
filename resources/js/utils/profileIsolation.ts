import { PanelUser } from '../types';

const GENERIC_TOKENS = new Set([
  'prince', 'school', 'academy', 'college', 'campus', 'road', 'sikar',
  'eduhub', 'world', 'higher', 'education', 'branch', 'reviews', 'rbse', 'cbse',
]);

const extractDistinctiveTokens = (value: string): string[] => {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && !GENERIC_TOKENS.has(tok));
};

export const resolveCanonicalSlug = (text: string = '', id: string = ''): string | null => {
  const tokens = extractDistinctiveTokens(`${text} ${id}`);
  return tokens.length > 0 ? tokens.join('_') : null;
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
  const assignedWings = (user.assigned_wings || []).map(w => w.trim());
  const allowedItems = assigned ? [assigned, ...assignedWings] : assignedWings;

  const locTitle = title.toLowerCase().trim();
  const locId = id.toLowerCase().trim();
  const cleanLocId = locId.replace(/^(accounts\/[^/]+\/locations\/|locations\/)/, '');

  if (allowedItems.length === 0) {
    return false;
  }

  if (allowedItems.some(i => i === '*' || i.toLowerCase() === 'all')) {
    return true;
  }

  const locTokens = new Set(extractDistinctiveTokens(locTitle));

  for (const item of allowedItems) {
    const itemLower = item.toLowerCase().trim();
    if (!itemLower) continue;

    const cleanItem = itemLower.replace(/^(accounts\/[^/]+\/locations\/|locations\/)/, '');

    if (locTitle && locTitle === itemLower) return true;
    if (locId && (locId === itemLower || cleanLocId === cleanItem)) return true;

    const itemTokens = extractDistinctiveTokens(itemLower);
    if (itemTokens.length > 0 && itemTokens.some((tok) => locTokens.has(tok))) {
      return true;
    }

    if (locTitle && (locTitle.includes(itemLower) || itemLower.includes(locTitle))) return true;
  }

  return false;
};
