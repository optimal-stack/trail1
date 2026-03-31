function toInitialsFromEmail(email) {
  const safeEmail = String(email || "").trim();
  if (!safeEmail || !safeEmail.includes("@")) return null;

  const localPart = safeEmail.split("@")[0] || "";
  const chunks = localPart
    .split(/[^A-Za-z0-9]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  if (chunks.length >= 2) {
    return `${chunks[0][0]}${chunks[1][0]}`.toUpperCase();
  }

  const compact = localPart.replace(/[^A-Za-z0-9]/g, "");
  if (!compact) return null;
  return compact.slice(0, 2).toUpperCase();
}

export function buildMemberInitialsMap(members, selfUserId, selfEmail) {
  const map = {};

  const safeMembers = Array.isArray(members) ? members : [];
  safeMembers.forEach((member) => {
    const userId = String(member?.user_id || "").trim();
    if (!userId) return;

    const email = member?.invitee_email;
    const initials = toInitialsFromEmail(email);
    if (initials) {
      map[userId] = initials;
    }
  });

  const selfKey = String(selfUserId || "").trim();
  const selfInitials = toInitialsFromEmail(selfEmail);
  if (selfKey && selfInitials) {
    map[selfKey] = selfInitials;
  }

  return map;
}

export function formatTransferTitle(title, initialsByUserId) {
  const raw = String(title || "").trim();
  if (!raw) return "Transfer";

  const match = raw.match(/^(Transfer\s+(?:to|from)\s+)(.+)$/i);
  if (!match) return raw;

  const prefix = match[1];
  const target = String(match[2] || "").trim();
  if (!target) return raw;

  const initials = initialsByUserId?.[target];
  if (!initials) return raw;

  return `${prefix}${initials}`;
}
