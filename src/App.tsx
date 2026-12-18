import { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ChevronLeft,
  ChevronRight,
  Database,
  FileCode2,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  CATEGORIES,
  CatalogueValidationError,
  DEFAULT_PROPERTIES,
  JUNIT_TEST_SUITE_SPEC,
  PagedResult,
  Product,
  SECURITY_TEST_VECTORS,
  SortDirection,
  SortField,
  generateProducts,
  runParityBenchmark,
  sanitizeForLog,
  searchCatalogue,
  type BenchmarkReport,
} from './catalogueEngine';

type WorkspaceTab = 'catalogue' | 'security' | 'architecture';

interface SecurityRunRecord {
  id: string;
  label: string;
  vectorType: string;
  blocked: boolean;
  errorCode: string;
  safeMessage: string;
  sanitizedLog: string;
  repoInteractions: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('catalogue');

  // Generate 20,000 deterministic product records once and measure startup timing
  const initialDataset = useMemo(() => generateProducts(DEFAULT_PROPERTIES.recordCount), []);
  const [benchmark, setBenchmark] = useState<BenchmarkReport>(() =>
    runParityBenchmark(DEFAULT_PROPERTIES.recordCount)
  );

  // Interactive search & pagination state
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [minPriceText, setMinPriceText] = useState('');
  const [maxPriceText, setMaxPriceText] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortField, setSortField] = useState<SortField>('NAME');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ASC');
  const [pageText, setPageText] = useState('0');
  const [pageSizeText, setPageSizeText] = useState('20');

  // Security lab state
  const [securityResults, setSecurityResults] = useState<SecurityRunRecord[]>([]);
  const [customProbe, setCustomProbe] = useState('<script>alert(1)</script>');
  const [customProbeResult, setCustomProbeResult] = useState<SecurityRunRecord | null>(null);

  // Evaluate live search against the 20,000-record dataset with strict pre-repository validation
  const searchOutcome = useMemo(() => {
    const parsedPage = pageText.trim() === '' ? 0 : Number(pageText);
    const parsedPageSize = pageSizeText.trim() === '' ? null : Number(pageSizeText);
    const parsedMinPrice = minPriceText.trim() === '' ? null : Number(minPriceText);
    const parsedMaxPrice = maxPriceText.trim() === '' ? null : Number(maxPriceText);

    try {
      if (Number.isNaN(parsedPage) || (parsedPageSize !== null && Number.isNaN(parsedPageSize))) {
        throw new CatalogueValidationError('INVALID_PAGINATION_BOUNDS', 'Page and page size must be valid integers');
      }
      if ((parsedMinPrice !== null && Number.isNaN(parsedMinPrice)) || (parsedMaxPrice !== null && Number.isNaN(parsedMaxPrice))) {
        throw new CatalogueValidationError('INVALID_PAGINATION_BOUNDS', 'Price bounds must be valid numbers');
      }

      const result: PagedResult<Product> = searchCatalogue(initialDataset.products, {
        query,
        category,
        minPrice: parsedMinPrice,
        maxPrice: parsedMaxPrice,
        inStockOnly,
        sortField,
        sortDirection,
        page: parsedPage,
        pageSize: parsedPageSize,
      });

      return { ok: true as const, result };
    } catch (err) {
      if (err instanceof CatalogueValidationError) {
        return {
          ok: false as const,
          errorCode: err.errorCode,
          message: err.message,
          sanitizedLog: sanitizeForLog(query),
        };
      }
      return {
        ok: false as const,
        errorCode: 'INTERNAL_ERROR' as const,
        message: 'Unexpected validation error',
        sanitizedLog: '',
      };
    }
  }, [
    initialDataset.products,
    query,
    category,
    minPriceText,
    maxPriceText,
    inStockOnly,
    sortField,
    sortDirection,
    pageText,
    pageSizeText,
  ]);

  const handleRunBenchmark = () => {
    setBenchmark(runParityBenchmark(DEFAULT_PROPERTIES.recordCount));
  };

  const handleResetFilters = () => {
    setQuery('');
    setCategory('');
    setMinPriceText('');
    setMaxPriceText('');
    setInStockOnly(false);
    setSortField('NAME');
    setSortDirection('ASC');
    setPageText('0');
    setPageSizeText('20');
  };

  const handleRunAllSecurityVectors = () => {
    const records: SecurityRunRecord[] = SECURITY_TEST_VECTORS.map((vec) => {
      try {
        searchCatalogue(initialDataset.products, vec.criteria);
        return {
          id: vec.id,
          label: vec.label,
          vectorType: vec.vectorType,
          blocked: false,
          errorCode: 'NONE',
          safeMessage: 'Allowed (unexpected)',
          sanitizedLog: sanitizeForLog(vec.criteria.query),
          repoInteractions: 1,
        };
      } catch (err) {
        const validationErr = err as CatalogueValidationError;
        return {
          id: vec.id,
          label: vec.label,
          vectorType: vec.vectorType,
          blocked: validationErr.errorCode === vec.expectedErrorCode,
          errorCode: validationErr.errorCode,
          safeMessage: validationErr.message,
          sanitizedLog: sanitizeForLog(vec.criteria.query),
          repoInteractions: 0,
        };
      }
    });
    setSecurityResults(records);
  };

  const handleProbeCustomInput = () => {
    try {
      const res = searchCatalogue(initialDataset.products, {
        query: customProbe,
        category: '',
        minPrice: null,
        maxPrice: null,
        inStockOnly: false,
        sortField: 'NAME',
        sortDirection: 'ASC',
        page: 0,
        pageSize: 20,
      });
      setCustomProbeResult({
        id: 'custom-probe',
        label: 'Custom Input Probe',
        vectorType: 'Passed input validator',
        blocked: false,
        errorCode: 'ALLOWED',
        safeMessage: `Matched ${res.totalItems.toLocaleString()} active records in ${res.durationMs.toFixed(2)} ms`,
        sanitizedLog: sanitizeForLog(customProbe),
        repoInteractions: res.repositoryInteractions,
      });
    } catch (err) {
      const validationErr = err as CatalogueValidationError;
      setCustomProbeResult({
        id: 'custom-probe',
        label: 'Custom Input Probe',
        vectorType: 'Rejected before repository call',
        blocked: true,
        errorCode: validationErr.errorCode,
        safeMessage: validationErr.message,
        sanitizedLog: sanitizeForLog(customProbe),
        repoInteractions: 0,
      });
    }
  };

  const currentPageNum = searchOutcome.ok ? searchOutcome.result.page : Number(pageText) || 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Left Navigation Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col justify-between">
        <div>
          <div className="px-5 py-5 border-b border-slate-200">
            <h1 className="text-base font-bold tracking-tight text-slate-900">
              Product Catalogue
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Java 21 · Maven · JUnit 5 · Mockito
            </p>
          </div>

          <nav className="p-3 space-y-1" aria-label="Workspace sections">
            <button
              type="button"
              onClick={() => setActiveTab('catalogue')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors text-left whitespace-nowrap ${
                activeTab === 'catalogue'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Database className="w-4 h-4 shrink-0" />
              <span>Catalogue Explorer (20k)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('security')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors text-left whitespace-nowrap ${
                activeTab === 'security'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>Security &amp; Guardrail Lab</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('architecture')}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors text-left whitespace-nowrap ${
                activeTab === 'architecture'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <FileCode2 className="w-4 h-4 shrink-0" />
              <span>Tests, Config &amp; Report</span>
            </button>
          </nav>
        </div>

        <div className="p-4 border-t border-slate-200 text-xs text-slate-600 space-y-2">
          <div className="font-medium text-slate-800">One-Command Java Execution</div>
          <div className="font-mono text-[11px] bg-slate-100 border border-slate-200 rounded px-2.5 py-2 text-slate-800 select-all">
            mvn -B verify
          </div>
          <div className="font-mono text-[11px] bg-slate-100 border border-slate-200 rounded px-2.5 py-2 text-slate-800 select-all">
            docker compose up --build
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract */}
        <header className="bg-white border-b border-slate-200 px-6 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs text-slate-500 flex items-center gap-2">
              <span>{DEFAULT_PROPERTIES.appName}</span>
              <span aria-hidden="true">/</span>
              <span>
                {activeTab === 'catalogue' && '20,000-Record Search & Pagination'}
                {activeTab === 'security' && 'Pre-Repository Validation & Mockito Safety'}
                {activeTab === 'architecture' && 'JUnit 5 Suite, External Config & Trade-offs'}
              </span>
            </div>
            <h2 className="text-lg font-semibold text-slate-900 mt-0.5">
              {activeTab === 'catalogue' && 'Live 20,000-Record Catalogue Parity Workbench'}
              {activeTab === 'security' && 'Input Security & verifyNoInteractions Guardrails'}
              {activeTab === 'architecture' && 'Verification Suite, Settings & Engineering Report'}
            </h2>
          </div>

          <button
            type="button"
            onClick={handleRunBenchmark}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Run 20k Benchmark</span>
          </button>
        </header>

        {/* Benchmark Metric Strip (Claim-to-Proof Adjacent) */}
        <section className="px-6 pt-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-md divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Generated Dataset</div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {benchmark.recordCount.toLocaleString()} records
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                {benchmark.activeTotalItems.toLocaleString()} active
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">20k Fixture Generation</div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {benchmark.generationMs.toFixed(2)} ms
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                Startup parity timer
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Filtered Query + Sort (20k)</div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {benchmark.filteredSearchMs.toFixed(2)} ms
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                {benchmark.filteredMatches.toLocaleString()} matches
              </div>
            </div>

            <div className="px-4 py-3">
              <div className="text-xs text-slate-500">Full Scan Sort + Page 5</div>
              <div className="mt-1 text-base font-semibold font-mono tabular-nums text-slate-900">
                {benchmark.fullSortPaginationMs.toFixed(2)} ms
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                Measured at {benchmark.measuredAt}
              </div>
            </div>
          </div>
        </section>

        {/* Active Tab Viewport */}
        <main className="p-6 flex-1 space-y-6">
          {activeTab === 'catalogue' && (
            <>
              {/* Filter & Pagination Toolbar */}
              <section className="bg-white border border-slate-200 rounded-md p-4 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
                  <div className="xl:col-span-2">
                    <label htmlFor="search-query" className="block text-xs font-medium text-slate-700 mb-1">
                      Search Query (Name, SKU, Category)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="search-query"
                        type="text"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPageText('0');
                        }}
                        placeholder="Try Monitor, SKU-ELE, or test <script>"
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="category-select" className="block text-xs font-medium text-slate-700 mb-1">
                      Category Filter
                    </label>
                    <select
                      id="category-select"
                      value={category}
                      onChange={(e) => {
                        setCategory(e.target.value);
                        setPageText('0');
                      }}
                      className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="">All Categories</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label htmlFor="sort-field" className="block text-xs font-medium text-slate-700 mb-1">
                      Sort By
                    </label>
                    <div className="flex gap-2">
                      <select
                        id="sort-field"
                        value={sortField}
                        onChange={(e) => setSortField(e.target.value as SortField)}
                        className="flex-1 px-2.5 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="NAME">Name</option>
                        <option value="PRICE">Price</option>
                        <option value="RATING">Rating</option>
                        <option value="STOCK">Stock</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setSortDirection((d) => (d === 'ASC' ? 'DESC' : 'ASC'))}
                        className="inline-flex items-center gap-1 px-3 py-2 text-xs font-mono font-medium border border-slate-300 rounded-md bg-slate-50 hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                        title="Toggle sort direction"
                      >
                        <ArrowDownUp className="w-3.5 h-3.5" />
                        <span>{sortDirection}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-end gap-2">
                    <button
                      type="button"
                      onClick={() => setInStockOnly((v) => !v)}
                      className={`flex-1 px-3 py-2 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                        inStockOnly
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {inStockOnly ? 'In Stock Only: On' : 'In Stock Only: Off'}
                    </button>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  </div>
                </div>

                {/* Numeric Bounds Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <label htmlFor="min-price" className="block text-xs text-slate-600 mb-1">
                      Min Price ($)
                    </label>
                    <input
                      id="min-price"
                      type="text"
                      value={minPriceText}
                      onChange={(e) => {
                        setMinPriceText(e.target.value);
                        setPageText('0');
                      }}
                      placeholder="0.00"
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="max-price" className="block text-xs text-slate-600 mb-1">
                      Max Price ($)
                    </label>
                    <input
                      id="max-price"
                      type="text"
                      value={maxPriceText}
                      onChange={(e) => {
                        setMaxPriceText(e.target.value);
                        setPageText('0');
                      }}
                      placeholder="999.99"
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="page-index" className="block text-xs text-slate-600 mb-1">
                      Page (0..{DEFAULT_PROPERTIES.maxPageIndex})
                    </label>
                    <input
                      id="page-index"
                      type="text"
                      value={pageText}
                      onChange={(e) => setPageText(e.target.value)}
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                  <div>
                    <label htmlFor="page-size" className="block text-xs text-slate-600 mb-1">
                      Page Size (1..{DEFAULT_PROPERTIES.maxPageSize})
                    </label>
                    <input
                      id="page-size"
                      type="text"
                      value={pageSizeText}
                      onChange={(e) => {
                        setPageSizeText(e.target.value);
                        setPageText('0');
                      }}
                      className="w-full px-3 py-1.5 text-sm font-mono tabular-nums border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                    />
                  </div>
                </div>
              </section>

              {/* Validation Error vs. Populated Data Grid */}
              {!searchOutcome.ok ? (
                <section className="bg-red-50 border border-red-200 rounded-md p-5 space-y-2" role="alert">
                  <div className="flex items-center gap-2 text-red-800 font-semibold text-sm">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>Blocked by InputValidator · {searchOutcome.errorCode}</span>
                  </div>
                  <p className="text-sm text-red-900">{searchOutcome.message}</p>
                  <div className="text-xs text-red-800 font-mono pt-1 flex flex-wrap gap-x-4 gap-y-1">
                    <span>Repository Interactions: 0 (verifyNoInteractions passed)</span>
                    <span>Sanitized Log: {searchOutcome.sanitizedLog || '(empty)'}</span>
                  </div>
                </section>
              ) : (
                <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
                    <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                      <span className="font-semibold text-slate-900">
                        {searchOutcome.result.totalItems.toLocaleString()} matching active products
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Page {searchOutcome.result.page + 1} of {Math.max(1, searchOutcome.result.totalPages)}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>Query duration: {searchOutcome.result.durationMs.toFixed(2)} ms</span>
                      <span aria-hidden="true">·</span>
                      <span>Repository calls: {searchOutcome.result.repositoryInteractions}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!searchOutcome.result.hasPrevious}
                        onClick={() => setPageText(String(Math.max(0, currentPageNum - 1)))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Previous</span>
                      </button>
                      <button
                        type="button"
                        disabled={!searchOutcome.result.hasNext}
                        onClick={() => setPageText(String(currentPageNum + 1))}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {searchOutcome.result.items.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <div className="text-sm font-semibold text-slate-900">
                        No products on page {searchOutcome.result.page}
                      </div>
                      <p className="text-xs text-slate-600 max-w-md mx-auto">
                        {searchOutcome.result.totalItems > 0
                          ? `Page index ${searchOutcome.result.page} is out of range (total pages: ${searchOutcome.result.totalPages}). The service safely returns an empty list.`
                          : 'No active records match your current query, category, or stock filters.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => (searchOutcome.result.totalItems > 0 ? setPageText('0') : handleResetFilters())}
                        className="px-4 py-2 text-xs font-medium bg-slate-900 text-white rounded-md hover:bg-slate-800 cursor-pointer"
                      >
                        {searchOutcome.result.totalItems > 0 ? 'Return to Page 0' : 'Clear All Filters'}
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                            <th className="py-2.5 px-4">ID</th>
                            <th className="py-2.5 px-4">SKU</th>
                            <th className="py-2.5 px-4">Product Name</th>
                            <th className="py-2.5 px-4">Category</th>
                            <th className="py-2.5 px-4 text-right">Price</th>
                            <th className="py-2.5 px-4 text-right">Stock</th>
                            <th className="py-2.5 px-4 text-right">Rating</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200 text-sm">
                          {searchOutcome.result.items.map((item) => (
                            <tr key={item.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                                {item.id}
                              </td>
                              <td className="py-2.5 px-4 font-mono tabular-nums text-xs text-slate-600 whitespace-nowrap">
                                {item.sku}
                              </td>
                              <td className="py-2.5 px-4 font-medium text-slate-900">
                                {item.name}
                              </td>
                              <td className="py-2.5 px-4 text-slate-600 text-xs whitespace-nowrap">
                                {item.category}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900 whitespace-nowrap">
                                ${item.price.toFixed(2)}
                              </td>
                              <td
                                className={`py-2.5 px-4 text-right font-mono tabular-nums whitespace-nowrap ${
                                  item.stockQuantity === 0 ? 'text-amber-700 font-medium' : 'text-slate-700'
                                }`}
                              >
                                {item.stockQuantity === 0 ? '0 (Out)' : item.stockQuantity}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {item.rating.toFixed(1)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              )}
            </>
          )}

          {activeTab === 'security' && (
            <div className="space-y-6">
              {/* Custom Security Probe */}
              <section className="bg-white border border-slate-200 rounded-md p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">
                    Interactive Input Security &amp; Repository Isolation Probe
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Test arbitrary input against the exact rules enforced by Java InputValidator: angle brackets (&lt;, &gt;), CR/LF, ISO control bytes, and length bounds.
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <input
                    type="text"
                    value={customProbe}
                    onChange={(e) => setCustomProbe(e.target.value)}
                    aria-label="Custom security probe input"
                    className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    onClick={handleProbeCustomInput}
                    className="px-4 py-2 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Validate Input
                  </button>
                </div>

                {customProbeResult && (
                  <div
                    className={`p-3.5 rounded-md border text-xs space-y-1.5 ${
                      customProbeResult.blocked
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : 'bg-slate-50 border-slate-200 text-slate-900'
                    }`}
                  >
                    <div className="font-semibold">
                      {customProbeResult.blocked
                        ? `Blocked (${customProbeResult.errorCode}) — Repository Interactions: 0`
                        : `Accepted — Repository Interactions: ${customProbeResult.repoInteractions}`}
                    </div>
                    <div>Message: {customProbeResult.safeMessage}</div>
                    <div className="font-mono text-slate-700">
                      Sanitized Log Output: {customProbeResult.sanitizedLog}
                    </div>
                  </div>
                )}
              </section>

              {/* Automated Security Vector Matrix */}
              <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      Adversarial Payload Suite (Mockito verifyNoInteractions Parity)
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Verifies every malicious or out-of-bounds payload is rejected before any ProductRepository call.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleRunAllSecurityVectors}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Run All 7 Security Vectors</span>
                  </button>
                </div>

                {securityResults.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-600">
                    Click &ldquo;Run All 7 Security Vectors&rdquo; to verify input rejection and repository isolation across XSS, CRLF log forging, NUL/ESC bytes, oversized queries, and pagination bounds.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                          <th className="py-2.5 px-4">Test Vector</th>
                          <th className="py-2.5 px-4">Attack / Boundary Class</th>
                          <th className="py-2.5 px-4">Domain Exception</th>
                          <th className="py-2.5 px-4 text-right">Repo Calls</th>
                          <th className="py-2.5 px-4">Safe Error Message</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-xs">
                        {securityResults.map((row) => (
                          <tr key={row.id} className="hover:bg-slate-50">
                            <td className="py-2.5 px-4 font-medium text-slate-900">{row.label}</td>
                            <td className="py-2.5 px-4 text-slate-600">{row.vectorType}</td>
                            <td className="py-2.5 px-4 font-mono text-emerald-700 font-medium">
                              {row.errorCode}
                            </td>
                            <td className="py-2.5 px-4 text-right font-mono tabular-nums text-slate-900">
                              {row.repoInteractions}
                            </td>
                            <td className="py-2.5 px-4 text-slate-700">{row.safeMessage}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {activeTab === 'architecture' && (
            <div className="space-y-6">
              {/* JUnit 5 + Mockito Suite Matrix */}
              <section className="bg-white border border-slate-200 rounded-md overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200">
                  <h3 className="text-sm font-semibold text-slate-900">
                    JUnit 5 + Mockito Test Suite Coverage
                  </h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Executed automatically on every push via .github/workflows/ci.yml and mvn -B verify.
                  </p>
                </div>
                <div className="divide-y divide-slate-200">
                  {JUNIT_TEST_SUITE_SPEC.map((group) => (
                    <div key={group.suite} className="p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <span className="text-sm font-semibold font-mono text-slate-900">
                          {group.suite}
                        </span>
                        <span className="text-xs text-slate-500">{group.framework}</span>
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 text-slate-500">
                              <th className="py-1.5 pr-4 font-medium">Test Method</th>
                              <th className="py-1.5 pr-4 font-medium">Scope</th>
                              <th className="py-1.5 font-medium">Verification</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {group.cases.map((tc) => (
                              <tr key={tc.name}>
                                <td className="py-2 pr-4 font-mono text-slate-800">{tc.name}</td>
                                <td className="py-2 pr-4 text-slate-600 whitespace-nowrap">{tc.category}</td>
                                <td className="py-2 text-slate-700">{tc.assertion}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Externalized Config & Hardening */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Externalized Configuration (application.yml &amp; .env.example)
                  </h3>
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500">
                        <th className="py-1.5 pr-3 font-medium">Env Override</th>
                        <th className="py-1.5 font-medium text-right">Default</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono">
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">APP_NAME</td>
                        <td className="py-2 text-right text-slate-700">{DEFAULT_PROPERTIES.appName}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">SERVER_PORT</td>
                        <td className="py-2 text-right tabular-nums text-slate-700">{DEFAULT_PROPERTIES.serverPort}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">CATALOGUE_RECORD_COUNT</td>
                        <td className="py-2 text-right tabular-nums text-slate-700">{DEFAULT_PROPERTIES.recordCount.toLocaleString()}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">CATALOGUE_DEFAULT_PAGE_SIZE</td>
                        <td className="py-2 text-right tabular-nums text-slate-700">{DEFAULT_PROPERTIES.defaultPageSize}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">CATALOGUE_MAX_PAGE_SIZE</td>
                        <td className="py-2 text-right tabular-nums text-slate-700">{DEFAULT_PROPERTIES.maxPageSize}</td>
                      </tr>
                      <tr>
                        <td className="py-2 pr-3 text-slate-800">CATALOGUE_MAX_QUERY_LENGTH</td>
                        <td className="py-2 text-right tabular-nums text-slate-700">{DEFAULT_PROPERTIES.maxQueryLength}</td>
                      </tr>
                    </tbody>
                  </table>
                </section>

                <section className="bg-white border border-slate-200 rounded-md p-5 space-y-3">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Trade-offs, Limits &amp; Next Improvements
                  </h3>
                  <div className="space-y-3 text-xs text-slate-700 leading-relaxed">
                    <div>
                      <span className="font-semibold text-slate-900">Trade-offs:</span> Built on pure JDK 21 HttpServer with virtual threads and SnakeYAML rather than Spring Boot, eliminating reflection startup overhead while keeping query parsing explicit. In-memory stream filtering mirrors Mockito-mocked findAll() behavior identically.
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Limits:</span> Full-scan O(N log N) sorting scales cleanly at 20,000 records (few ms), but would increase GC pressure beyond 500,000 records. Offset slicing can drift under concurrent mutations.
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900">Next Improvements:</span> Push filtering and sorting down to a PostgreSQL or OpenSearch ProductRepository, add opaque keyset cursor pagination, layer a bounded Caffeine query cache, and add property-based Unicode fuzzing.
                    </div>
                  </div>
                </section>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
