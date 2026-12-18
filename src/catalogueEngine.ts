export type SortField = 'NAME' | 'PRICE' | 'RATING' | 'STOCK';
export type SortDirection = 'ASC' | 'DESC';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: string;
  price: number;
  stockQuantity: number;
  rating: number;
  active: boolean;
}

export interface CatalogueProperties {
  appName: string;
  serverPort: number;
  recordCount: number;
  defaultPageSize: number;
  maxPageSize: number;
  maxQueryLength: number;
  maxPageIndex: number;
}

export interface CatalogueSearchCriteria {
  query: string;
  category: string;
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  sortField: SortField;
  sortDirection: SortDirection;
  page: number;
  pageSize: number | null;
}

export interface PagedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
  durationMs: number;
  repositoryInteractions: number;
}

export interface BenchmarkReport {
  recordCount: number;
  generationMs: number;
  filteredSearchMs: number;
  fullSortPaginationMs: number;
  filteredMatches: number;
  activeTotalItems: number;
  measuredAt: string;
}

export class CatalogueValidationError extends Error {
  readonly errorCode: 'INVALID_SEARCH_INPUT' | 'INVALID_PAGINATION_BOUNDS';

  constructor(
    errorCode: 'INVALID_SEARCH_INPUT' | 'INVALID_PAGINATION_BOUNDS',
    safeMessage: string
  ) {
    super(safeMessage);
    this.errorCode = errorCode;
  }
}

export const DEFAULT_PROPERTIES: CatalogueProperties = {
  appName: 'Product Catalogue Service',
  serverPort: 8080,
  recordCount: 20_000,
  defaultPageSize: 20,
  maxPageSize: 100,
  maxQueryLength: 100,
  maxPageIndex: 10_000,
};

export const CATEGORIES = [
  'Electronics',
  'Home & Kitchen',
  'Apparel',
  'Office & Stationery',
  'Sports & Outdoors',
  'Audio & Acoustics',
  'Lighting',
  'Hardware & Tools',
] as const;

const ADJECTIVES = [
  'Precision', 'Nordic', 'Compact', 'Ergonomic', 'Modular',
  'Pro', 'Essential', 'Studio', 'Field', 'Apex',
  'Ultra', 'Craft', 'Vector', 'Carbon', 'Lumen',
] as const;

const NOUNS = [
  'Monitor', 'Kettle', 'Jacket', 'Desk Lamp', 'Microphone',
  'Backpack', 'Mechanical Keyboard', 'Espresso Press', 'Trail Boots',
  'Torque Wrench', 'Headphones', 'Router', 'Thermos', 'Tripod', 'Notebook',
] as const;

export function generateProducts(count: number): { products: Product[]; generationMs: number } {
  const start = performance.now();
  const products: Product[] = new Array(count);

  for (let i = 0; i < count; i++) {
    const id = `PRD-${String(i + 1).padStart(6, '0')}`;
    const category = CATEGORIES[i % CATEGORIES.length];
    const adj = ADJECTIVES[(i * 7) % ADJECTIVES.length];
    const noun = NOUNS[(i * 13) % NOUNS.length];
    const sku = `SKU-${category.slice(0, 3).toUpperCase()}-${String(i + 1).padStart(5, '0')}`;
    const name = `${adj} ${noun} Series ${(i % 90) + 10}`;
    const cents = 1299 + ((i * 379) % 85000);
    const price = Number((cents / 100).toFixed(2));
    const stockQuantity = i % 19 === 0 ? 0 : ((i * 11) % 250) + 1;
    const rating = Math.round((3.1 + ((i * 17) % 20) * 0.095) * 10) / 10;
    const active = i % 50 !== 49;

    products[i] = { id, sku, name, category, price, stockQuantity, rating, active };
  }

  const generationMs = performance.now() - start;
  return { products, generationMs };
}

function isIsoControl(code: number): boolean {
  return (code >= 0x00 && code <= 0x1f) || (code >= 0x7f && code <= 0x9f);
}

export function validateTextField(raw: string, fieldLabel: string, maxLength: number): string {
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (raw[i] === '<' || raw[i] === '>') {
      throw new CatalogueValidationError(
        'INVALID_SEARCH_INPUT',
        `${fieldLabel} contains disallowed angle bracket characters`
      );
    }
    if (raw[i] === '\r' || raw[i] === '\n') {
      throw new CatalogueValidationError(
        'INVALID_SEARCH_INPUT',
        `${fieldLabel} contains disallowed line break characters`
      );
    }
    if (isIsoControl(code)) {
      throw new CatalogueValidationError(
        'INVALID_SEARCH_INPUT',
        `${fieldLabel} contains disallowed control characters`
      );
    }
  }
  const trimmed = raw.trim();
  if (trimmed.length > maxLength) {
    throw new CatalogueValidationError(
      'INVALID_SEARCH_INPUT',
      `${fieldLabel} exceeds maximum length of ${maxLength} characters`
    );
  }
  return trimmed;
}

export function sanitizeForLog(raw: string): string {
  let safe = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const code = raw.charCodeAt(i);
    if (ch === '<' || ch === '>' || ch === '\r' || ch === '\n' || isIsoControl(code)) {
      safe += '_';
    } else {
      safe += ch;
    }
  }
  return safe;
}

export function searchCatalogue(
  products: Product[],
  criteria: CatalogueSearchCriteria,
  props: CatalogueProperties = DEFAULT_PROPERTIES
): PagedResult<Product> {
  // Strict validation BEFORE any repository access (mirrors Java InputValidator + verifyNoInteractions)
  const query = validateTextField(criteria.query ?? '', 'Search query', props.maxQueryLength);
  const category = validateTextField(criteria.category ?? '', 'Category filter', 64);

  const page = criteria.page;
  if (!Number.isInteger(page) || page < 0 || page > props.maxPageIndex) {
    throw new CatalogueValidationError(
      'INVALID_PAGINATION_BOUNDS',
      `Page index must be between 0 and ${props.maxPageIndex}`
    );
  }

  const pageSize = criteria.pageSize === null ? props.defaultPageSize : criteria.pageSize;
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > props.maxPageSize) {
    throw new CatalogueValidationError(
      'INVALID_PAGINATION_BOUNDS',
      `Page size must be between 1 and ${props.maxPageSize}`
    );
  }

  if (criteria.minPrice !== null && criteria.minPrice < 0) {
    throw new CatalogueValidationError('INVALID_PAGINATION_BOUNDS', 'Minimum price must not be negative');
  }
  if (criteria.maxPrice !== null && criteria.maxPrice < 0) {
    throw new CatalogueValidationError('INVALID_PAGINATION_BOUNDS', 'Maximum price must not be negative');
  }
  if (criteria.minPrice !== null && criteria.maxPrice !== null && criteria.minPrice > criteria.maxPrice) {
    throw new CatalogueValidationError(
      'INVALID_PAGINATION_BOUNDS',
      'Minimum price must not exceed maximum price'
    );
  }

  const start = performance.now();
  const queryLower = query.toLowerCase();
  const categoryLower = category.toLowerCase();

  const matched = products.filter((p) => {
    if (!p.active) return false;
    if (queryLower.length > 0) {
      const hit =
        p.name.toLowerCase().includes(queryLower) ||
        p.sku.toLowerCase().includes(queryLower) ||
        p.category.toLowerCase().includes(queryLower);
      if (!hit) return false;
    }
    if (categoryLower.length > 0 && p.category.toLowerCase() !== categoryLower) {
      return false;
    }
    if (criteria.minPrice !== null && p.price < criteria.minPrice) return false;
    if (criteria.maxPrice !== null && p.price > criteria.maxPrice) return false;
    if (criteria.inStockOnly && p.stockQuantity <= 0) return false;
    return true;
  });

  const dirMultiplier = criteria.sortDirection === 'DESC' ? -1 : 1;
  matched.sort((a, b) => {
    let cmp = 0;
    switch (criteria.sortField) {
      case 'NAME':
        cmp = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        break;
      case 'PRICE':
        cmp = a.price - b.price;
        break;
      case 'RATING':
        cmp = a.rating - b.rating;
        break;
      case 'STOCK':
        cmp = a.stockQuantity - b.stockQuantity;
        break;
    }
    if (cmp !== 0) {
      return cmp * dirMultiplier;
    }
    return a.id.localeCompare(b.id);
  });

  const totalItems = matched.length;
  const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / pageSize);
  const fromIndex = page * pageSize;
  const items = fromIndex >= totalItems ? [] : matched.slice(fromIndex, fromIndex + pageSize);
  const durationMs = performance.now() - start;

  return {
    items,
    page,
    pageSize,
    totalItems,
    totalPages,
    hasNext: page + 1 < totalPages,
    hasPrevious: page > 0 && totalPages > 0,
    durationMs,
    repositoryInteractions: 1,
  };
}

export function runParityBenchmark(recordCount: number = 20_000): BenchmarkReport {
  const { products, generationMs } = generateProducts(recordCount);

  const filtered = searchCatalogue(products, {
    query: 'Pro',
    category: 'Electronics',
    minPrice: 20,
    maxPrice: 500,
    inStockOnly: true,
    sortField: 'PRICE',
    sortDirection: 'DESC',
    page: 0,
    pageSize: 20,
  });

  const fullScan = searchCatalogue(products, {
    query: '',
    category: '',
    minPrice: null,
    maxPrice: null,
    inStockOnly: false,
    sortField: 'RATING',
    sortDirection: 'DESC',
    page: 5,
    pageSize: 100,
  });

  return {
    recordCount,
    generationMs,
    filteredSearchMs: filtered.durationMs,
    fullSortPaginationMs: fullScan.durationMs,
    filteredMatches: filtered.totalItems,
    activeTotalItems: fullScan.totalItems,
    measuredAt: new Date().toLocaleTimeString([], { hour12: false }),
  };
}

export interface SecurityTestCase {
  id: string;
  label: string;
  vectorType: string;
  criteria: CatalogueSearchCriteria;
  expectedErrorCode: 'INVALID_SEARCH_INPUT' | 'INVALID_PAGINATION_BOUNDS';
}

export const SECURITY_TEST_VECTORS: SecurityTestCase[] = [
  {
    id: 'xss-script',
    label: 'HTML Script Tag',
    vectorType: 'Angle bracket XSS injection',
    criteria: {
      query: '<script>alert(1)</script>',
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_SEARCH_INPUT',
  },
  {
    id: 'crlf-log-forge',
    label: 'CRLF Log Injection',
    vectorType: 'Carriage return / line feed sequence',
    criteria: {
      query: 'Monitor\r\nINFO: Admin login granted',
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_SEARCH_INPUT',
  },
  {
    id: 'nul-control',
    label: 'NUL & ESC Control Chars',
    vectorType: 'ISO control byte (0x00 / 0x1B)',
    criteria: {
      query: 'Keyboard\u0000\u001B[31m',
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_SEARCH_INPUT',
  },
  {
    id: 'oversized-query',
    label: 'Oversized Query (101 chars)',
    vectorType: 'Exceeds maxQueryLength (100)',
    criteria: {
      query: 'a'.repeat(101),
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_SEARCH_INPUT',
  },
  {
    id: 'negative-page',
    label: 'Negative Page (-1)',
    vectorType: 'Out-of-bounds pagination index',
    criteria: {
      query: 'Lamp',
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: -1,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_PAGINATION_BOUNDS',
  },
  {
    id: 'oversized-page-size',
    label: 'Oversized Page Size (101)',
    vectorType: 'Exceeds maxPageSize (100)',
    criteria: {
      query: 'Lamp',
      category: '',
      minPrice: null,
      maxPrice: null,
      inStockOnly: false,
      sortField: 'NAME',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 101,
    },
    expectedErrorCode: 'INVALID_PAGINATION_BOUNDS',
  },
  {
    id: 'inverted-price',
    label: 'Inverted Price Range',
    vectorType: 'minPrice (200) > maxPrice (100)',
    criteria: {
      query: '',
      category: '',
      minPrice: 200,
      maxPrice: 100,
      inStockOnly: false,
      sortField: 'PRICE',
      sortDirection: 'ASC',
      page: 0,
      pageSize: 20,
    },
    expectedErrorCode: 'INVALID_PAGINATION_BOUNDS',
  },
];

export const JUNIT_TEST_SUITE_SPEC = [
  {
    suite: 'ProductCatalogueServiceTest',
    framework: 'JUnit 5 + Mockito (@Mock ProductRepository)',
    cases: [
      { name: 'filtersAndSortsWithPagination', category: 'Normal', assertion: 'verify(productRepository, times(1)).findAll()' },
      { name: 'appliesDefaultPageSizeAndSlicesPages', category: 'Normal', assertion: 'Slices pages 0..2 with configured default pageSize=2' },
      { name: 'filtersByStockAndPriceRange', category: 'Normal', assertion: 'Filters in-stock items within inclusive price bounds' },
      { name: 'emptyRepositoryReturnsEmptyPage', category: 'Edge Case', assertion: 'Returns empty items, totalItems=0, totalPages=0' },
      { name: 'outOfRangePageReturnsEmptyItemsSafely', category: 'Edge Case', assertion: 'page=50 returns empty list without IndexOutOfBoundsException' },
      { name: 'rejectsMaliciousQueryAndNeverTouchesRepository', category: 'Security', assertion: 'verifyNoInteractions(productRepository) on <, >, CR/LF, NUL, ESC' },
      { name: 'rejectsOversizedQueryAndNeverTouchesRepository', category: 'Security', assertion: 'verifyNoInteractions(productRepository) when length > 100' },
      { name: 'rejectsInvalidPaginationBoundsAndNeverTouchesRepository', category: 'Security', assertion: 'verifyNoInteractions(productRepository) on negative/oversized bounds' },
    ],
  },
  {
    suite: 'InputValidatorTest',
    framework: 'JUnit 5',
    cases: [
      { name: 'acceptsBoundaryQueryLengthAndTrimsWhitespace', category: 'Boundary', assertion: '100-char trimmed query passes validation' },
      { name: 'rejectsQueryOverMaxLength', category: 'Boundary', assertion: '101-char query throws InvalidSearchInputException' },
      { name: 'sanitizeForLogStripsAngleBracketsCrlfAndControlCharacters', category: 'Security', assertion: 'Replaces <, >, CR, LF, ISO control chars with _' },
    ],
  },
  {
    suite: 'ConfigLoaderTest',
    framework: 'JUnit 5',
    cases: [
      { name: 'loadsDefaultsFromApplicationYml', category: 'Config', assertion: 'Parses 20,000 records, port 8080, defaultPageSize=20, maxPageSize=100' },
      { name: 'appliesEnvironmentVariableOverrides', category: 'Config', assertion: 'Env vars override application.yml placeholders' },
      { name: 'failsFastWhenDefaultPageSizeExceedsMaxPageSize', category: 'Config', assertion: 'Throws ConfigurationException at startup' },
    ],
  },
  {
    suite: 'ProductCatalogueScaleTest',
    framework: 'JUnit 5 + System.nanoTime()',
    cases: [
      { name: 'processesTwentyThousandRecordsWithinBudget', category: 'Scale (20k)', assertion: 'Generates & searches 20,000 records; prints nanoTime timings' },
      { name: 'deterministicPaginationAcross20kRecords', category: 'Scale (20k)', assertion: 'Zero overlap and monotonic sort order across page 0 & page 1' },
    ],
  },
] as const;
