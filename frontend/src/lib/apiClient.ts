import type { MeasureKind } from './measures';
import { getLanguage, t, type Language } from '../i18n';
import type { ShoppingDepartments } from './shoppingCategories';
import type { NewShoppingItem, ShoppingHistoryEntry } from './shoppingNames';
import type { ImportQuota, RecipeImportJob, RecipeImportJobs, RecipePhotoGroups } from './recipeImport';
import type {
  ApiMeal,
  ApiMealInput,
  ApiProfile,
  ApiProfileInput,
  ApiRecentMeal,
  ApiRecipe,
  ApiRecipeInput,
  ApiShoppingItem,
  ApiShoppingItemInput,
  ApiShoppingRecipe,
  ApiShoppingRecipeInput,
  Product,
  ProductSearchPage,
  RecipeSummary,
} from './apiTypes';

const API_BASE_URL = import.meta.env.VITE_API_URL || (
  import.meta.env.MODE === 'development'
    ? 'http://localhost:8080'
    : 'https://api.mealories.com'
);

const LEGACY_TOKEN_KEY = 'mp_auth_token';
const USER_KEY = 'mp_auth_user';

export type UserRole = 'USER' | 'ADMIN';

export interface AuthUser {
  userId: string;
  email: string;
  name: string;
  role?: UserRole;
  language?: Language | null;
}

export interface ProductSearchFilters {
  maxKcal?: string;
  minProtein?: string;
  maxFat?: string;
  maxCarbs?: string;
}

export interface ProductSearchParams {
  query: string;
  page: number;
  size: number;
  filters: ProductSearchFilters;
}

interface CurrentUserResponse {
  user_id: string;
  email: string;
  name: string;
  role: UserRole;
  language?: Language | null;
}

type TokenSource = () => Promise<string | null>;

let tokenSource: TokenSource | null = null;

export function hasSession(): boolean {
  return tokenSource !== null && getStoredUser() !== null;
}

export function getStoredUser(): AuthUser | null {
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function toAuthUser(data: CurrentUserResponse): AuthUser {
  return { userId: data.user_id, email: data.email, name: data.name, role: data.role, language: data.language };
}

export function clearSession() {
  tokenSource = null;
  localStorage.removeItem(LEGACY_TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(message: string, status: number, body: unknown = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

let longPendingRequestsCount = 0;

async function request<T>(
  method: string,
  path: string,
  body?: unknown,
  requiresAuth = true,
  slowNotice = true
): Promise<T> {
  const isFormData = body instanceof FormData;
  const headers: Record<string, string> = {
    'Accept-Language': getLanguage(),
  };
  if (!isFormData) headers['Content-Type'] = 'application/json';

  const token = requiresAuth && tokenSource ? await tokenSource() : null;
  if (token) headers['Authorization'] = `Bearer ${token}`;

  let isLong = false;
  const timeoutId = setTimeout(() => {
    if (!slowNotice) return;
    isLong = true;
    longPendingRequestsCount++;
    if (longPendingRequestsCount === 1) {
      window.dispatchEvent(new CustomEvent('backend-loading', { detail: { isLoading: true } }));
    }
  }, 10000);

  try {
    const res = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers,
      body: isFormData ? body : body ? JSON.stringify(body) : undefined,
    });

    if (!res.ok) {
      if (res.status === 401 && token) {
        clearSession();
        window.dispatchEvent(new Event('auth-change'));
        throw new ApiError(t('api.sessionExpired'), 401);
      }
      let message: string;
      let errorBody: unknown = null;
      try {
        const err = await res.json();
        errorBody = err;
        message = err.error || err.message || t('api.serverError', { status: res.status });
      } catch {
        message = t('api.serverError', { status: res.status });
      }
      throw new ApiError(message, res.status, errorBody);
    }

    if (res.status === 204) return undefined as T;

    const text = await res.text();
    return (text ? JSON.parse(text) : undefined) as T;
  } finally {
    clearTimeout(timeoutId);
    if (isLong) {
      longPendingRequestsCount--;
      if (longPendingRequestsCount === 0) {
        window.dispatchEvent(new CustomEvent('backend-loading', { detail: { isLoading: false } }));
      }
    }
  }
}

async function loadAccount(source: TokenSource | null): Promise<AuthUser> {
  const user = toAuthUser(await request<CurrentUserResponse>('GET', '/api/auth/me'));
  if (tokenSource !== source) throw new Error(t('api.sessionExpired'));
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  return user;
}

export const api = {
  auth: {
    async signIn(source: TokenSource): Promise<AuthUser> {
      tokenSource = source;
      try {
        return await loadAccount(source);
      } catch (error) {
        if (tokenSource === source) tokenSource = null;
        throw error;
      }
    },

    async refresh(): Promise<AuthUser> {
      return loadAccount(tokenSource);
    },

    logout() {
      clearSession();
    },

    getUser(): AuthUser | null {
      return getStoredUser();
    },
  },

  account: {
    async delete(): Promise<void> {
      return request<void>('DELETE', '/api/account');
    },

    async saveLanguage(language: Language): Promise<void> {
      return request<void>('PUT', '/api/account/language', { language });
    }
  },

  profile: {
    async get(): Promise<ApiProfile> {
      return request<ApiProfile>('GET', '/api/profile');
    },

    async update(data: ApiProfileInput): Promise<ApiProfile> {
      return request<ApiProfile>('PUT', '/api/profile', data);
    },

    async giveHealthConsent(): Promise<ApiProfile> {
      return request<ApiProfile>('POST', '/api/profile/health-consent');
    },

    async withdrawHealthConsent(): Promise<ApiProfile> {
      return request<ApiProfile>('DELETE', '/api/profile/health-consent');
    },

    async markTipSeen(id: string): Promise<ApiProfile> {
      return request<ApiProfile>('PUT', `/api/profile/seen-tips/${id}`);
    },

    async forgetSeenTips(): Promise<ApiProfile> {
      return request<ApiProfile>('DELETE', '/api/profile/seen-tips');
    }
  },

  products: {
    async search({ query, page, size, filters }: ProductSearchParams): Promise<ProductSearchPage> {
      const params = new URLSearchParams({ q: query.trim(), page: String(page), size: String(size) });
      const filterParams: Record<keyof ProductSearchFilters, string> = {
        maxKcal: 'max_kcal', minProtein: 'min_protein', maxFat: 'max_fat', maxCarbs: 'max_carbs',
      };
      for (const [key, param] of Object.entries(filterParams)) {
        const value = filters[key as keyof ProductSearchFilters];
        if (value !== undefined && value !== '') params.set(param, value);
      }
      return request<ProductSearchPage>('GET', `/api/products/search?${params}`);
    },
    async getById(id: string): Promise<Product> {
      return request<Product>('GET', `/api/products/${id}`);
    },
    async getByBarCode(barCode: string): Promise<Product> {
      return request<Product>('GET', `/api/products/barcode/${encodeURIComponent(barCode)}`);
    },
    async getExistingByBarCode(barCode: string): Promise<Product> {
      return request<Product>('GET', `/api/products/barcode/${encodeURIComponent(barCode)}/existing`);
    },
    async create(data: Record<string, unknown>): Promise<Product> {
      return request<Product>('POST', '/api/products', data);
    },
    async update(id: string, data: Record<string, unknown>): Promise<Product> {
      return request<Product>('PUT', `/api/products/${id}`, data);
    },
    async createOwnVersion(id: string, data: Record<string, unknown>): Promise<Product> {
      return request<Product>('POST', `/api/products/${id}/own-version`, data);
    },
    async delete(id: string): Promise<void> {
      return request<void>('DELETE', `/api/products/${id}`);
    },
    async saved(): Promise<Product[]> {
      return request<Product[]>('GET', '/api/products/saved');
    },
    async own(): Promise<Product[]> {
      return request<Product[]>('GET', '/api/products/own');
    },
    async save(id: string): Promise<void> {
      return request<void>('POST', `/api/products/${id}/saved`);
    },
    async unsave(id: string): Promise<void> {
      return request<void>('DELETE', `/api/products/${id}/saved`);
    }
  },

  measureKinds: {
    async list(): Promise<MeasureKind[]> {
      return request<MeasureKind[]>('GET', '/api/measure-kinds');
    }
  },

  recipes: {
    async getAll(): Promise<ApiRecipe[]> {
      return request<ApiRecipe[]>('GET', '/api/recipes');
    },
    async getById(id: string): Promise<ApiRecipe> {
      return request<ApiRecipe>('GET', `/api/recipes/${id}`);
    },
    async create(data: ApiRecipeInput): Promise<ApiRecipe> {
      return request<ApiRecipe>('POST', '/api/recipes', data);
    },
    async update(id: string, data: ApiRecipeInput): Promise<ApiRecipe> {
      return request<ApiRecipe>('PUT', `/api/recipes/${id}`, data);
    },
    async archive(id: string): Promise<ApiRecipe> {
      return request<ApiRecipe>('PATCH', `/api/recipes/${id}/archive`);
    },
    async restore(id: string): Promise<RecipeSummary> {
      return request<RecipeSummary>('PATCH', `/api/recipes/${id}/restore`);
    },
    async saved(): Promise<RecipeSummary[]> {
      return request<RecipeSummary[]>('GET', '/api/recipes/saved');
    },
    async save(id: string): Promise<void> {
      return request<void>('POST', `/api/recipes/${id}/saved`);
    },
    async unsave(id: string): Promise<void> {
      return request<void>('DELETE', `/api/recipes/${id}/saved`);
    },
    async uploadImage(photo: Blob): Promise<string> {
      const form = new FormData();
      form.append('file', photo, 'recipe-photo.jpg');
      const { url } = await request<{ url: string }>('POST', '/api/recipes/images', form);
      return url;
    }
  },

  recipeImports: {
    async quota(): Promise<ImportQuota> {
      return request<ImportQuota>('GET', '/api/recipe-imports/quota');
    },
    async start({ photos, pdf, text, url }: { photos?: Blob[]; pdf?: File; text?: string; url?: string }): Promise<RecipeImportJob> {
      const form = new FormData();
      photos?.forEach((photo, index) => form.append('files', photo, `recipe-import-${index + 1}.jpg`));
      if (pdf) form.append('files', pdf, pdf.name);
      if (text) form.append('text', text);
      if (url) form.append('url', url);
      return request<RecipeImportJob>('POST', '/api/recipe-imports/jobs', form, true, false);
    },
    async groupPhotos(photos: Blob[]): Promise<RecipePhotoGroups> {
      const form = new FormData();
      photos.forEach((photo, index) => form.append('files', photo, `recipe-photo-${index + 1}.jpg`));
      return request<RecipePhotoGroups>('POST', '/api/recipe-imports/photo-groups', form, true, false);
    },
    async list(): Promise<RecipeImportJobs> {
      return request<RecipeImportJobs>('GET', '/api/recipe-imports/jobs', undefined, true, false);
    },
    async get(id: string): Promise<RecipeImportJob> {
      return request<RecipeImportJob>('GET', `/api/recipe-imports/jobs/${id}`, undefined, true, false);
    },
    async saveRecipe(id: string, index: number, recipe: unknown): Promise<RecipeSummary> {
      return request<RecipeSummary>('POST', `/api/recipe-imports/jobs/${id}/recipes/${index}`, recipe);
    },
    async dismissRecipe(id: string, index: number): Promise<void> {
      return request<void>('DELETE', `/api/recipe-imports/jobs/${id}/recipes/${index}`);
    },
    async restoreRecipe(id: string, index: number): Promise<void> {
      return request<void>('POST', `/api/recipe-imports/jobs/${id}/recipes/${index}/restore`);
    },
    async dismiss(id: string): Promise<void> {
      return request<void>('DELETE', `/api/recipe-imports/jobs/${id}`);
    },
    async restore(id: string): Promise<void> {
      return request<void>('POST', `/api/recipe-imports/jobs/${id}/restore`);
    }
  },

  push: {
    async key(): Promise<{ public_key?: string | null }> {
      return request<{ public_key?: string | null }>('GET', '/api/push/key', undefined, true, false);
    },
    async subscribe({ endpoint, keys }: PushSubscriptionJSON): Promise<void> {
      return request<void>('PUT', '/api/push/subscription', { endpoint, keys }, true, false);
    }
  },

  meals: {
    async getRange(from: string, to: string): Promise<ApiMeal[]> {
      return request<ApiMeal[]>('GET', `/api/meals?${new URLSearchParams({ from, to })}`);
    },
    async recent(): Promise<ApiRecentMeal[]> {
      return request<ApiRecentMeal[]>('GET', '/api/meals/recent');
    },
    async getById(id: string): Promise<ApiMeal> {
      return request<ApiMeal>('GET', `/api/meals/${id}`);
    },
    async add(data: ApiMealInput): Promise<ApiMeal> {
      return request<ApiMeal>('POST', '/api/meals', data);
    },
    async update(id: string, data: ApiMealInput): Promise<ApiMeal> {
      return request<ApiMeal>('PUT', `/api/meals/${id}`, data);
    },
    async delete(id: string): Promise<void> {
      return request<void>('DELETE', `/api/meals/${id}`);
    }
  },

  shoppingList: {
    async getItems(): Promise<ApiShoppingItem[]> {
      return request<ApiShoppingItem[]>('GET', '/api/shopping-list');
    },
    async getRecipes(): Promise<ApiShoppingRecipe[]> {
      return request<ApiShoppingRecipe[]>('GET', '/api/shopping-list/recipes');
    },
    async addItem(data: ApiShoppingItemInput): Promise<ApiShoppingItem> {
      return request<ApiShoppingItem>('POST', '/api/shopping-list', data);
    },
    async addRecipe(data: ApiShoppingRecipeInput): Promise<ApiShoppingRecipe> {
      return request<ApiShoppingRecipe>('POST', '/api/shopping-list/recipes', data);
    },
    async toggleItem(id: string, is_checked: boolean): Promise<ApiShoppingItem> {
      return request<ApiShoppingItem>('PATCH', `/api/shopping-list/${id}`, { is_checked });
    },
    async renameItem(id: string, ingredient_name: string, keep_department: boolean): Promise<ApiShoppingItem> {
      return request<ApiShoppingItem>('PATCH', `/api/shopping-list/${id}`, { ingredient_name, keep_department });
    },
    async addNewItems(items: NewShoppingItem[]): Promise<ApiShoppingItem[]> {
      return request<ApiShoppingItem[]>('POST', '/api/shopping-list/items', { items });
    },
    async removeItems(ids: string[]): Promise<void> {
      return request<void>('POST', '/api/shopping-list/removals', { ids });
    },
    async getHistory(): Promise<ShoppingHistoryEntry[]> {
      return request<ShoppingHistoryEntry[]>('GET', '/api/shopping-list/history');
    },
    async stopSuggesting(name: string): Promise<void> {
      return request<void>('POST', '/api/shopping-list/history/hidden', { name });
    },
    async getDepartments(): Promise<ShoppingDepartments> {
      return request<ShoppingDepartments>('GET', '/api/shopping-list/departments');
    },
    async assignDepartment(data: { product_name: string; department?: string; new_department_name?: string }): Promise<ShoppingDepartments> {
      return request<ShoppingDepartments>('PUT', '/api/shopping-list/departments/assignments', data);
    },
    async deleteDepartment(id: string): Promise<ShoppingDepartments> {
      return request<ShoppingDepartments>('DELETE', `/api/shopping-list/departments/${encodeURIComponent(id)}`);
    },
    async clearAll(): Promise<void> {
      return request<void>('DELETE', '/api/shopping-list/clear');
    }
  },

  get<T>(path: string): Promise<T> {
    return request<T>('GET', path);
  },
  post<T>(path: string, body: unknown): Promise<T> {
    return request<T>('POST', path, body);
  },
  put<T>(path: string, body: unknown): Promise<T> {
    return request<T>('PUT', path, body);
  },
  patch<T>(path: string, body?: unknown): Promise<T> {
    return request<T>('PATCH', path, body);
  },
  delete<T>(path: string): Promise<T> {
    return request<T>('DELETE', path);
  },
};
