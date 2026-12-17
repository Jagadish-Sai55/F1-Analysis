const cookieMap = new Map();

export function __setMockCookies(entries) {
  cookieMap.clear();
  for (const [k, v] of Object.entries(entries || {})) {
    if (v !== undefined && v !== null) {
      cookieMap.set(k, String(v));
    }
  }
}

export async function cookies() {
  return {
    get(name) {
      const value = cookieMap.get(name);
      return value !== undefined ? { name, value } : undefined;
    },
  };
}
