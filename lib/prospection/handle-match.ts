/** Vérifie qu'un compte trouvé par recherche porte un mot du commerce. */
const STOP_WORDS = new Set([
  "restaurant", "bar", "cafe", "le", "la", "les", "l", "de", "du", "des",
  "et", "chez", "hotel", "pub", "brasserie", "creperie", "boutique",
  "ville", "d", "a", "versailles", "paris", "chesnay", "sevres", "yvelines",
]);

function words(value: string): string[] {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .split(/[^a-z0-9]+/).filter(Boolean);
}

export function handleMatchesBusiness(businessName: string, handle: string): boolean {
  const significant = words(businessName).filter((word) => word.length >= 4 && !STOP_WORDS.has(word));
  const normalizedHandle = words(handle).join("");
  if (!normalizedHandle || significant.length === 0) return false;
  return significant.some((word) => normalizedHandle.includes(word) ||
    (normalizedHandle.length >= 4 && word.includes(normalizedHandle)));
}
