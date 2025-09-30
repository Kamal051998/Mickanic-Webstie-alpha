import { ServiceCategory } from "@/api/entities";
import { getCache, setCache } from "@/components/utils/cache";

const CACHE_KEY = "svcCategories_v1";
const TEN_MIN = 10 * 60 * 1000;

export async function fetchServiceCategories(force = false) {
  if (!force) {
    const cached = getCache(CACHE_KEY);
    if (cached && Array.isArray(cached)) return cached;
  }

  try {
    const categories = await ServiceCategory.list("name");
    if (Array.isArray(categories)) {
      setCache(CACHE_KEY, categories, TEN_MIN);
    }
    return categories;
  } catch (err) {
    const cached = getCache(CACHE_KEY);
    if (cached && Array.isArray(cached)) return cached;
    throw err;
  }
}