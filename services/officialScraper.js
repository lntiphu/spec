const cheerio = require('cheerio');
const { extractDeviceSpecsWithAI } = require('./llmClient');

const BRAND_CONFIG = {
  Lenovo: {
    domains: ['psref.lenovo.com', 'lenovo.com'],
    patterns: [/\b(thinkpad|ideapad|legion|loq|yoga|thinkbook|thinkcentre|thinkstation)\b/i, /\b(20|21|81|82|83)[a-z0-9]{2,8}\b/i],
    directSearch: (q) => `https://psref.lenovo.com/Search?kw=${encodeURIComponent(q)}`
  },
  Dell: {
    domains: ['dell.com'],
    patterns: [/\b(latitude|xps|inspiron|vostro|optiplex|precision|alienware|poweredge|dell)\b/i],
    directSearch: (q) => `https://www.dell.com/support/search/en-us#q=${encodeURIComponent(q)}`
  },
  HP: {
    domains: ['support.hp.com', 'hp.com', 'h20195.www2.hp.com'],
    patterns: [/\b(probook|elitebook|pavilion|victus|omen|zbook|envy|spectre|prodesk|elitedesk|hp)\b/i, /\b[0-9a-z]{5}(pa|pt|ua|av)\b/i],
    directSearch: (q) => `https://support.hp.com/us-en/search?q=${encodeURIComponent(q)}`
  },
  ASUS: {
    domains: ['asus.com', 'rog.asus.com'],
    patterns: [/\b(asus|rog|strix|zephyrus|tuf|zenbook|vivobook|expertbook|proart|nuc14|g614|g513|fa507|fx507|ux340|ux540|prime\s+b|tuf\s+gaming)\b/i],
    directSearch: (q) => `https://www.asus.com/searchresult?searchType=products&searchKey=${encodeURIComponent(q)}`
  },
  Acer: {
    domains: ['acer.com'],
    patterns: [/\b(acer|nitro|predator|aspire|swift|travelmate|an515|anv15|an16|ph315|phn16|a515|a315|sf314)\b/i],
    directSearch: (q) => `https://www.acer.com/us-en/search?search=${encodeURIComponent(q)}`
  },
  MSI: {
    domains: ['msi.com'],
    patterns: [/\b(msi|katana|cyborg|stealth|raider|vector|titan|prestige|summit|modern\s+1[45]|thin\s+gf|thin\s+a15|c13m|b13v|a13v|mag\s+b|mpg\s+z)\b/i],
    directSearch: (q) => `https://www.msi.com/search/${encodeURIComponent(q)}`
  },
  Apple: {
    domains: ['support.apple.com', 'apple.com'],
    patterns: [/\b(macbook|imac|mac\s+mini|mac\s+studio|mac\s+pro|apple|a2[0-9]{3}|a3[0-9]{3}|mrx[a-z0-9]{2}|mba\s+m[1-4]|mbp\s+m[1-4])\b/i],
    directSearch: (q) => `https://support.apple.com/kb/index?page=search&q=${encodeURIComponent(q)}`
  },
  Gigabyte: {
    domains: ['gigabyte.com'],
    patterns: [/\b(gigabyte|aorus|aero\s+1[456]|b650m?\s+aorus|z790\s+aorus|x670|b760m?\s+ds3h)\b/i],
    directSearch: (q) => `https://www.gigabyte.com/Search?kw=${encodeURIComponent(q)}`
  },
  ASRock: {
    domains: ['asrock.com'],
    patterns: [/\b(asrock|steel\s+legend|taichi|pro\s+rs|pg\s+riptide)\b/i],
    directSearch: (q) => `https://www.asrock.com/general/search.asp?q=${encodeURIComponent(q)}`
  },
  Intel: {
    domains: ['intel.com', 'ark.intel.com'],
    patterns: [/\b(intel|core\s+i[3579]|core\s+ultra|xeon|bx807|i[3579]-1[0-4]\d{2,3})\b/i],
    directSearch: (q) => `https://www.intel.com/content/www/us/en/search.html#q=${encodeURIComponent(q)}`
  },
  AMD: {
    domains: ['amd.com'],
    patterns: [/\b(amd|ryzen|radeon|threadripper|epyc|rx\s+[6789]\d{3})\b/i],
    directSearch: (q) => `https://www.amd.com/en/search.html#q=${encodeURIComponent(q)}`
  },
  NVIDIA: {
    domains: ['nvidia.com'],
    patterns: [/\b(nvidia|geforce|rtx\s+[2345]\d{3}|gtx\s+1\d{3}|quadro)\b/i],
    directSearch: (q) => `https://www.nvidia.com/en-us/search/?q=${encodeURIComponent(q)}`
  },
  Samsung: {
    domains: ['semiconductor.samsung.com', 'samsung.com'],
    patterns: [/\b(samsung|mz-v\w+|990\s+pro|980\s+pro|970\s+evo|870\s+evo|galaxy\s+book)\b/i],
    directSearch: (q) => `https://semiconductor.samsung.com/search/?searchText=${encodeURIComponent(q)}`
  },
  Kingston: {
    domains: ['kingston.com'],
    patterns: [/\b(kingston|fury\s+impact|fury\s+beast|kc3000|kf[45]\w+|snv[23]s)\b/i],
    directSearch: (q) => `https://www.kingston.com/en/search?q=${encodeURIComponent(q)}`
  },
  Crucial: {
    domains: ['crucial.com'],
    patterns: [/\b(crucial|ct\d+g|p3\s+plus|p5\s+plus|t500|t700|mx500)\b/i],
    directSearch: (q) => `https://www.crucial.com/search?q=${encodeURIComponent(q)}`
  },
  WD: {
    domains: ['westerndigital.com', 'shop.sandisk.com'],
    patterns: [/\b(wd\s+black|wd\s+blue|sn850x|sn770|sn740|sn580|western\s+digital|wds\d+t)\b/i],
    directSearch: (q) => `https://www.westerndigital.com/search?q=${encodeURIComponent(q)}`
  },
  Canon: {
    domains: ['canon.com', 'vn.canon', 'canon-asia.com', 'usa.canon.com', 'canon.co.uk'],
    patterns: [/\b(canon|lbp\s*\d+|pixma|imageclass|maxify|imagerunner|mf\d{3,4}|g[1-6]\d{3})\b/i],
    directSearch: (q) => `https://vn.canon/vi/consumer/products/search?q=${encodeURIComponent(q)}`
  },
  Epson: {
    domains: ['epson.com', 'epson.com.vn', 'epson.co.uk'],
    patterns: [/\b(epson|ecotank|workforce|lq-\d+|l\d{4}|m\d{4}|wf-\w+)\b/i],
    directSearch: (q) => `https://www.epson.com.vn/search?text=${encodeURIComponent(q)}`
  },
  Brother: {
    domains: ['brother.com', 'brother.com.vn', 'support.brother.com', 'brother-usa.com'],
    patterns: [/\b(brother|hl-[a-z0-9-]+|dcp-[a-z0-9-]+|mfc-[a-z0-9-]+)\b/i],
    directSearch: (q) => `https://support.brother.com/g/b/productsearch.aspx?c=vn&lang=vi&q=${encodeURIComponent(q)}`
  },
  Ricoh: {
    domains: ['ricoh.com', 'ricoh.com.vn'],
    patterns: [/\b(ricoh|aficio|im\s*c?\d{3,4}|sp\s*\d{3,4}|mp\s*\d{3,4})\b/i],
    directSearch: (q) => `https://www.ricoh.com/search?q=${encodeURIComponent(q)}`
  },
  Pantum: {
    domains: ['pantum.com', 'global.pantum.com'],
    patterns: [/\b(pantum|p25\d{2}|p33\d{2}|m65\d{2}|m71\d{2}|bm51\d{2})\b/i],
    directSearch: (q) => `https://global.pantum.com/search/?keyword=${encodeURIComponent(q)}`
  },
  LG: {
    domains: ['lg.com'],
    patterns: [/\b(lg\s+gram|ultragear|ultrafine|ultrawide|27gp\w+|27up\w+|34wn\w+)\b/i],
    directSearch: (q) => `https://www.lg.com/vn/search/search-all?search=${encodeURIComponent(q)}`
  },
  'TP-Link': {
    domains: ['tp-link.com'],
    patterns: [/\b(tp-?link|archer\s+\w+|deco\s+\w+|omada|tl-sg\w+|eap\d+)\b/i],
    directSearch: (q) => `https://www.tp-link.com/vn/search/?q=${encodeURIComponent(q)}`
  },
  Cisco: {
    domains: ['cisco.com'],
    patterns: [/\b(cisco|catalyst|cbs\d+|c\d{4}-|meraki)\b/i],
    directSearch: (q) => `https://search.cisco.com/search?query=${encodeURIComponent(q)}`
  },
  MikroTik: {
    domains: ['mikrotik.com'],
    patterns: [/\b(mikrotik|rb\d{3,4}|ccr\d+|crs\d+|hap\s+ax)\b/i],
    directSearch: (q) => `https://mikrotik.com/products?q=${encodeURIComponent(q)}`
  },
  Synology: {
    domains: ['synology.com'],
    patterns: [/\b(synology|diskstation|rackstation|ds\d{3,4}\+?)\b/i],
    directSearch: (q) => `https://www.synology.com/en-global/search?q=${encodeURIComponent(q)}`
  }
};

const ALL_OFFICIAL_DOMAINS = Object.values(BRAND_CONFIG).flatMap((b) => b.domains);

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// Short-lived in-memory cache avoids repeating the same expensive web lookup.
const lookupCache = new Map();
const lookupContextById = new Map();
const LOOKUP_CACHE_TTL_MS = 10 * 60 * 1000;

function normalizeQuery(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[–—−]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function detectBrand(query, explicitBrand) {
  if (explicitBrand && explicitBrand !== 'auto' && BRAND_CONFIG[explicitBrand]) {
    return explicitBrand;
  }
  const text = (query || '').trim();
  for (const [brand, cfg] of Object.entries(BRAND_CONFIG)) {
    if (cfg.patterns.some((rx) => rx.test(text))) {
      return brand;
    }
  }
  return null;
}

function detectCategory(query, titleBlob = '') {
  const q = (query || '').toLowerCase();
  const qt = `${q} ${(titleBlob || '').toLowerCase()}`;

  // 1. Máy in / Printer
  if (/\b(printer|máy\s*in|laserjet|deskjet|officejet|smart\s+tank|neverstop|lbp\s*\d+|m\d{3,4}dw|pixma|imageclass|maxify|imagerunner|ecotank|workforce|lq-\d+|hl-[a-z0-9]|dcp-[a-z0-9]|mfc-[a-z0-9]|pantum|ricoh\s+(im|sp|mp)|xerox|photocopy)\b/.test(qt)) {
    return 'Máy in';
  }
  // 2. Màn hình / Monitor
  if (/\b(monitor|màn\s*hình|ultrasharp|ultragear|ultrafine|odyssey\s+g\d|proart\s+display|p2[47]\d{2}|u2[47]\d{2}|s2[47]\d{2}|27gp\w+|27up\w+)\b/.test(qt) && !/\b(laptop|notebook)\b/.test(q)) {
    return 'Màn hình';
  }
  // 3. Thiết bị mạng / NAS
  if (/\b(router|switch|access\s+point|wi-?fi\s+mesh|archer\s+\w+|deco\s+\w+|omada|tl-sg|eap\d+|catalyst|cbs\d+|mikrotik|rb\d{3,4}|ccr\d+|crs\d+|hap\s+ax|fortigate|unifi|synology|diskstation|ds\d{3,4}\+?)\b/.test(qt)) {
    return 'Thiết bị mạng / NAS';
  }
  // 4. PC / Workstation / Mini PC
  if (/\b(workstation|tower|desktop\s*pc|sff|small\s+form\s+factor|optiplex|thinkcentre|thinkstation|prodesk|elitedesk|precision\s+\d{4}\s*(tower|sff)|z2\s+g\d|z4\s+g\d|z6\s+g\d|z8\s+g\d|nuc\d*|mini\s*pc|mac\s+mini|mac\s+studio|imac)\b/.test(qt) && !/\b(laptop|notebook|mobile\s+workstation|zbook|thinkpad\s+p\d+)\b/.test(qt)) {
    return 'PC / Mini PC';
  }
  // 5. Laptop
  if (/\b(laptop|notebook|thinkpad|ideapad|legion|loq|yoga|thinkbook|latitude|xps|inspiron|vostro|probook|elitebook|zbook|pavilion|victus|omen|rog\s+strix|zephyrus|tuf\s+gaming|zenbook|vivobook|expertbook|nitro|predator|aspire|swift|katana|modern|macbook|lg\s+gram)\b/.test(qt)) {
    return 'Laptop';
  }
  if (/\b(mainboard|motherboard|bo mạch chủ|socket am5|socket lga1700|b650|b760|z790|x670|h610|a520)\b/.test(qt)) {
    return 'Mainboard';
  }
  if (/\b(core\s+i[3579]-\d{4,5}\w*|core\s+ultra\s+\d\s+\d{3}\w*|ryzen\s+[3579]\s+\d{4}\w*|xeon\s+\w+)\b/.test(q)) {
    return 'CPU';
  }
  if (/\b(rtx\s+\d{4}|gtx\s+\d{4}|radeon\s+rx\s+\d{4}|geforce|graphics\s+card)\b/.test(q)) {
    return 'GPU';
  }
  if (/\b(mz-v|kc3000|sn850|sn770|sn740|990\s+pro|980\s+pro|nvme\s+ssd|solid\s+state\s+drive)\b/.test(q)) {
    return 'SSD';
  }
  if (/\b(kf[45]\w+|ct\d+g|fury\s+impact|vengeance|ddr[45]-\d{4}\s*(so-?dimm|dimm))\b/.test(q)) {
    return 'RAM';
  }
  return 'Laptop';
}

function isOfficialUrl(url, detectedBrand) {
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (detectedBrand && BRAND_CONFIG[detectedBrand]) {
      if (BRAND_CONFIG[detectedBrand].domains.some((d) => host === d || host.endsWith('.' + d))) {
        return true;
      }
    }
    return ALL_OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

function cleanDdgRedirect(href) {
  if (!href) return '';
  try {
    if (href.startsWith('//')) href = 'https:' + href;
    const u = new URL(href);
    const uddg = u.searchParams.get('uddg');
    if (uddg) return decodeURIComponent(uddg);
    return href;
  } catch {
    return href;
  }
}

async function fetchWithTimeout(url, timeoutMs = 7000, returnResponse = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,vi;q=0.8'
      }
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    return returnResponse ? { text, finalUrl: res.url } : text;
  } finally {
    clearTimeout(timer);
  }
}

async function searchDuckDuckGoLite(query) {
  try {
    const url = `https://lite.duckduckgo.com/lite/?q=${encodeURIComponent(query)}`;
    const html = await fetchWithTimeout(url, 7000);
    const $ = cheerio.load(html);
    const items = [];
    $('a.result-link').each((_, el) => {
      const title = $(el).text().trim();
      const rawHref = $(el).attr('href') || '';
      const href = cleanDdgRedirect(rawHref);
      const snippet = $(el).closest('tr').next('tr').find('.result-snippet').text().replace(/\s+/g, ' ').trim();
      if (title && href.startsWith('http')) {
        items.push({ title, url: href, snippet, engine: 'DuckDuckGo' });
      }
    });
    return items;
  } catch {
    return [];
  }
}

async function searchBingHtml(query) {
  try {
    const url = `https://www.bing.com/search?q=${encodeURIComponent(query)}&setlang=en`;
    const html = await fetchWithTimeout(url, 7000);
    const $ = cheerio.load(html);
    const items = [];
    $('li.b_algo').each((_, el) => {
      const a = $(el).find('h2 a').first();
      const title = a.text().trim();
      let href = a.attr('href') || '';
      const snippet = $(el).find('.b_caption p, .b_lineclamp2, .b_lineclamp3').first().text().replace(/\s+/g, ' ').trim();
      if (title && href.startsWith('http')) {
        items.push({ title, url: href, snippet, engine: 'Bing' });
      }
    });
    return items;
  } catch {
    return [];
  }
}

async function scrapePdfContent(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9500);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENT }
    });
    if (!res.ok) return null;
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 8 * 1024 * 1024) return null; // skip huge PDFs > 8MB

    const pdfParse = require('pdf-parse');
    const buf = Buffer.from(await res.arrayBuffer());
    let text = '';
    if (typeof pdfParse === 'function') {
      const data = await pdfParse(buf);
      text = data.text || '';
    } else if (pdfParse.PDFParse) {
      const parser = new pdfParse.PDFParse({ data: buf });
      try { text = (await parser.getText()).text || ''; } finally { await parser.destroy(); }
    }
    if (!text || text.length < 100) return null;

    // Clean PDF lines while preserving line breaks for structured datasheet matching
    const cleanLines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length > 2 && !/^--\s*\d+\s+of\s+\d+\s*--$/i.test(l));

    return {
      url,
      finalUrl: res.url,
      pageTitle: 'Tài liệu PDF của hãng',
      metaDesc: '',
      kvText: cleanLines.slice(0, 420).join('\n'),
      bodyText: cleanLines.join('\n').slice(0, 55000),
      isPdf: true
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function scrapePageContent(url) {
  if (/\.pdf(\?|$)/i.test(url)) return scrapePdfContent(url);
  try {
    const { text: html, finalUrl } = await fetchWithTimeout(url, 6500, true);
    const $ = cheerio.load(html);
    $('script, style, noscript, svg, nav, footer, header').remove();

    const pageTitle = $('title').text().replace(/\s+/g, ' ').trim();
    const metaDesc = $('meta[name="description"]').attr('content') || '';

    // Extract key-value rows from tables and definition lists (skip table-of-contents / header noise)
    const headerNoise = /^(processor family|type\s*\||tgp\s*\||green certifications|standard ports|optional ports|sustainability|operating environment|key features|model\s*\|)/i;
    const kvPairs = [];
    $('tr').each((_, tr) => {
      const cells = $(tr).find('th, td').map((__, c) => $(c).text().replace(/\s+/g, ' ').trim()).get().filter(Boolean);
      if (cells.length >= 2 && cells[0].length < 55 && cells[1].length < 280 && !headerNoise.test(cells[1])) {
        kvPairs.push(`${cells[0]}: ${cells.slice(1).join(' | ')}`);
      }
    });
    $('dl').each((_, dl) => {
      const dts = $(dl).find('dt');
      const dds = $(dl).find('dd');
      dts.each((idx, dt) => {
        const k = $(dt).text().replace(/\s+/g, ' ').trim();
        const v = $(dds[idx]).text().replace(/\s+/g, ' ').trim();
        if (k && v && k.length < 60) kvPairs.push(`${k}: ${v}`);
      });
    });

    const bodyText = $('body').text().replace(/\s+/g, ' ').trim().slice(0, 18000);
    return {
      url,
      finalUrl,
      pageTitle,
      metaDesc,
      kvText: kvPairs.slice(0, 80).join('\n'),
      bodyText
    };
  } catch {
    return null;
  }
}

function cleanExtractedValue(val) {
  if (!val) return null;
  let s = val.replace(/\s+/g, ' ').replace(/^[:|\-–•\s]+/, '').trim();
  // Remove trailing dangling open parenthesis like "(up to 5"
  if (s.includes('(') && !s.includes(')')) {
    s = s.replace(/\s*\([^)]*$/, '').trim();
  }
  return s.replace(/[,;:\s]+$/, '').trim() || null;
}

function firstMatch(text, regexes) {
  for (const rx of regexes) {
    const m = text.match(rx);
    if (m) {
      const cleaned = cleanExtractedValue(m[1] || m[0]);
      if (cleaned && cleaned.length >= 3) return cleaned;
    }
  }
  return null;
}

function extractSpecsFromText(modelCode, brand, category, combinedText, kvText) {
  const fullText = `${kvText}\n${combinedText}`;
  const isDesktop = category === 'PC / Mini PC' || category === 'Mainboard';

  const cpu = firstMatch(fullText, [
    /(?:Processor\s+family|Available\s+Processors)\s*[:|\t\n]\s*([^\n]{10,160})/i,
    /((?:1[0-4]th\s+Gen\s+)?Intel®?\s+Core™?\s+(?:Ultra\s+)?(?:i[3579]|Ultra\s+[579])[-\s]?\w+(?:\s*\([^)]{3,50}\))?(?:[^\n;]{0,55})?)/i,
    /(AMD\s+Ryzen™?\s+(?:PRO\s+)?[3579]\s+\w+[^\n;]{0,55})/i,
    /(Apple\s+M[1-4]\s*(?:Pro|Max|Ultra)?[^\n;]{0,40})/i,
    /(?:Processor|CPU)\s*[:|]\s*(?!Family|Name|Model)([^\n;]{10,120})/i
  ]) || 'Xem chi tiết tại trang chủ hãng';

  const gpu = firstMatch(fullText, [
    /(?:Available\s+Graphics|Discrete\s+Graphics|Professional\s+Graphics)\s*[:|\t\n]\s*([^\n]{10,160})/i,
    /((?:up\s+to\s+)?NVIDIA®?\s+(?:GeForce\s+)?RTX™?\s*(?:A\d{4}|\d{4}\s*(?:Ada|Ti|SUPER|Laptop)?)(?:[^\n;]{0,65})?)/i,
    /(AMD\s+Radeon™?\s+(?:Pro\s+|RX\s+)?[\w\s]{2,35})/i,
    /(?:Graphics|GPU)\s*[:|]\s*(?!Card\s*$|Type\s*\|)([^\n;]{8,120})/i,
    /(Intel®?\s+(?:Iris®?\s+Xe|Arc™?|UHD)\s*Graphics[^\n;]{0,40})/i
  ]) || 'Đồ họa tích hợp / Xem trang chủ';

  const ramDefault = firstMatch(fullText, [
    /(\b\d+\s+DIMMs?\s+(?:for\s+)?up\s+to\s+\d+\s*GB\s+DDR[45][^\n]{0,60})/i,
    /(\b(?:up\s+to\s+)?(?:8|12|16|24|32|64|128|192|256)\s*GB\s+(?:LPDDR5X?|DDR[45])[-\s]?\d{0,4}[^\n;]{0,60})/i,
    /(?:Maximum\s+memory|Memory\s+and\s+storage)\s*[:|\t\n]\s*([^\n]*(?:GB|DDR|DIMM)[^\n]{0,110})/i,
    /(\b(?:LPDDR5X?|DDR[45])[-\s]\d{4}[^\n;]{0,55})/i
  ]) || 'Chưa rõ — kiểm tra tài liệu hãng';

  const storageDefault = firstMatch(fullText, [
    /(?:Internal\s+storage|Storage\s+Support)\s*[:|\t\n]\s*([^\n]{10,150})/i,
    /((?:up\s+to\s+)?\d+\s*TB\s+with\s+\d+x?\s*M\.2[^\n]{0,60})/i,
    /(\b(?:256\s*GB|512\s*GB|1\s*TB|2\s*TB|4\s*TB)\s+(?:PCIe®?|NVMe™?|M\.2|SSD)[^\n;]{0,65})/i,
    /(?:Storage|Hard\s+Drive|SSD)\s*[:|]\s*(?!Controller|Drive\s+Bays)([^\n;]{8,130})/i,
    /(M\.2\s+(?:2280|2242|2230)\s+PCIe[^\n;]{0,50})/i
  ]) || 'Chưa rõ — kiểm tra tài liệu hãng';

  const display = isDesktop
    ? (firstMatch(fullText, [
        /(?:Display\s+Support|Multi-?display)\s*[:|\t\n]\s*([^\n]{8,120})/i,
        /((?:DisplayPort™?\s*1\.4|HDMI\s*2\.[01])[^\n;]{0,80})/i
      ]) || 'PC để bàn / Workstation — xuất hình qua DisplayPort / HDMI / Card đồ họa rời')
    : (firstMatch(fullText, [
        /(?:Display|Screen)\s*[:|\t\n]\s*(?!Green)([^\n;]{8,130})/i,
        /(\b1[3-8](?:\.[0-9])?["”\s-]*(?:inch)?\s*(?:FHD\+?|QHD\+?|WUXGA|WQXGA|UHD|4K|OLED|IPS|Liquid Retina)[^\n;]{0,55})/i
      ]) || 'Xem chi tiết tại trang chủ');

  const ports = firstMatch(fullText, [
    /(?:Ports\s+and\s+Connectors|Front|Rear|Standard\s+Ports|I\/O\s+Ports)\s*[:|\t\n]\s*((?:[^.\n]*(?:USB|Thunderbolt|DisplayPort|HDMI|RJ-?45|Ethernet|Audio)[^\n]{5,140}))/i,
    /(\b\d+\s*(?:x\s*)?(?:SuperSpeed\s+)?USB\s+Type-[AC][^\n]{10,130})/i,
    /((?:Thunderbolt™?\s*[34]|DisplayPort™?\s*1\.4|HDMI\s*2\.[01])[^\n;]{8,110})/i
  ]) || 'USB-C / USB-A / DisplayPort / HDMI / RJ-45 (xem chi tiết tại trang chủ)';

  const battery = isDesktop
    ? (firstMatch(fullText, [
        /(?:Power|Power\s+supply)\s*[:|\t\n]\s*([^\n]{8,130})/i,
        /(\b(?:180|240|300|350|450|500|550|650|700|750|850|1000)\s*W\b[^\n;]{0,70})/i
      ]) || 'Nguồn PSU tích hợp (xem công suất tại tài liệu hãng)')
    : (firstMatch(fullText, [
        /(?:Battery)\s*[:|\t\n]\s*([^\n;]{6,100})/i,
        /(\b\d{2,3}(?:\.\d)?\s*Wh\b[^\n;]{0,50})/i
      ]) || 'Xem chi tiết tại trang chủ');

  const weight = firstMatch(fullText, [
    /(?:Weight)\s*[:|\t\n]\s*([^\n;]{4,70})/i,
    /((?:Starting\s+at\s+)?\d{1,2}(?:\.\d{1,2})?\s*kg\b[^\n;]{0,30})/i
  ]) || 'Xem chi tiết tại trang chủ';

  // Upgrade intelligence extraction
  const lower = fullText.toLowerCase();
  const hasExplicitSlots = /\b((?:1|2|4|8|one|two|four)\s*x?\s*(?:ddr[45]\s+)?(?:so-?dimm|u?dimm)s?(?:\s+slots?)?|so-?dimm|dimm\s+slots?|camm2)\b/.test(lower);
  const isSolderedOnly =
    !isDesktop &&
    /\b(soldered|not\s+upgradable|non-?upgradable|unified\s+memory|lpddr[45]x?)\b/.test(lower) &&
    !hasExplicitSlots;

  const ramTypeMatch = firstMatch(fullText, [
    /((?:LPDDR5X?|DDR5|DDR4)[-\s]?\d{4}(?:\s*(?:MHz|MT\/s))?(?:\s*(?:ECC|non-ECC|SO-?DIMM|UDIMM|DIMM))?)/i,
    /(DDR[45]\s+(?:memory|SO-?DIMM|DIMM|ECC)|LPDDR5X?)/i
  ]);

  const ramSlotMatch = firstMatch(fullText, [
    /(?:Memory\s+slots|RAM\s+slots)\s*[:|\t]\s*([^\n]*\d[^\n]{2,60})/i,
    /(\b(?:two|2|four|4|eight|8)\s+(?:x\s*)?(?:DDR[45]\s+)?(?:SO-?DIMM|UDIMM|DIMM)s?(?:\s*slots?)?[^\n;]{0,65})/i,
    /(\b\(?[248]\)?\s+(?:DDR[45]\s+)?(?:SO-?DIMM|UDIMM|DIMM)s?(?:\s+slots?)?[^\n;]{0,55})/i,
    /(\b(?:one|1)\s+(?:x\s*)?(?:DDR[45]\s+)?(?:SO-?DIMM|UDIMM|DIMM)\s+slot[^\n;]{0,45})/i,
    /(up\s+to\s+\d+\s*GB[^\n;]{0,50}(?:SO-?DIMM|DIMM)[^\n;]{0,30})/i
  ]);

  const ramMaxMatch = firstMatch(fullText, [
    /(?:Max(?:imum)?\s+memory|up\s+to)\s*[:\s]*(\d{2,3}\s*GB(?:\s+DDR[45])?)/i
  ]);

  const ssdSlotMatch = firstMatch(fullText, [
    /(\b(?:\(?[1-4]\)?\s*x?\s*|two\s+|three\s+|four\s+)M\.2\s*(?:2280|2242|2230)?(?:\s+(?:storage|PCIe|NVMe|SSD|slots?))[^\n;]{0,65})/i,
    /(M\.2\s*(?:2280|2242|2230)\s*(?:PCIe®?|NVMe™?|Gen\s*[345])[^\n;]{0,55})/i,
    /(\b[1-4]\s*x?\s*M\.2\s+(?:2280|2242|2230)[^\n;]{0,50})/i
  ]);

  const ssdMaxMatch = firstMatch(fullText, [
    /(?:up\s+to)\s+(\d{1,2}\s*TB)\s+(?:with\s+\d+x?\s*M\.2|storage|NVMe|SSD)/i
  ]);

  const parsedRamMaxGb = ramMaxMatch ? parseInt(ramMaxMatch, 10) : 0;
  const ramUpgradable =
    !isSolderedOnly &&
    (Boolean(ramSlotMatch) || hasExplicitSlots || isDesktop || parsedRamMaxGb >= 32);

  const ssdUpgradable = !/\b(macbook|soldered\s+ssd|emmc\s+only)\b/i.test(`${modelCode} ${fullText}`);
  const dimmLabel = isDesktop ? 'DIMM (Desktop/Workstation)' : 'SO-DIMM (Laptop)';

  const upgrade = {
    ramUpgradable,
    ramType: ramTypeMatch
      ? `${ramTypeMatch}${isDesktop && !/dimm/i.test(ramTypeMatch) ? ' DIMM' : ''}`
      : (isSolderedOnly ? 'RAM hàn chết (LPDDR / Onboard)' : `Chuẩn ${dimmLabel} (xem DDR4/DDR5 chi tiết tại trang chủ)`),
    ramSlots: ramSlotMatch || (isSolderedOnly ? '0 khe trống (hàn chết trên mainboard)' : `Có khe cắm ${dimmLabel} mở rộng (xem số khe chính xác trong datasheet hãng)`),
    ramMax: ramMaxMatch ? `Hỗ trợ tối đa ${ramMaxMatch}` : (isSolderedOnly ? 'Không nâng cấp được' : 'Xem giới hạn tối đa trên trang chủ'),
    ramNote: isSolderedOnly
      ? 'Dữ liệu chính hãng ghi nhận bộ nhớ hàn chết (soldered/LPDDR/Unified Memory), không thể gắn thêm RAM.'
      : (ramSlotMatch
        ? `Trích xuất từ tài liệu hãng: ${ramSlotMatch}. Chọn đúng chuẩn ${ramTypeMatch || dimmLabel} khi nâng cấp.`
        : `Thiết bị hỗ trợ nâng cấp RAM (${ramMaxMatch ? 'tối đa ' + ramMaxMatch : dimmLabel}). Bấm link Datasheet PDF / Trang chủ bên cạnh để xem bảng cấu hình khe cắm chi tiết.`),
    ssdUpgradable,
    ssdSlots: ssdSlotMatch || (ssdUpgradable ? 'Hỗ trợ M.2 NVMe (xem số khe chi tiết trong datasheet hãng)' : '0 khe M.2 (SSD hàn chết)'),
    ssdMax: ssdMaxMatch ? `Hỗ trợ tối đa ${ssdMaxMatch}` : (ssdUpgradable ? 'Thường hỗ trợ 2TB - 4TB mỗi khe M.2' : 'Không nâng cấp được bên trong'),
    ssdNote: ssdSlotMatch
      ? `Trích xuất từ tài liệu hãng: ${ssdSlotMatch}.`
      : (ssdUpgradable
        ? 'Kiểm tra đúng kích thước khe M.2 (2280 hay 2230/2242) và khay SATA (nếu có) trong datasheet chính hãng.'
        : 'SSD hàn chết trên bo mạch chủ, chỉ có thể mở rộng bằng ổ cứng gắn ngoài USB-C/Thunderbolt.')
  };

  // --- DEEP TECHNICAL EXTRACTION (Bus, ECC, M.2, SATA, RAID, PCIe Slots, PSU/Power) ---
  const busMatches = [...new Set(
    (fullText.match(/\b(?:DDR[45]|LPDDR[45]X?)[-\s]?(?:2400|2666|2933|3200|3600|4000|4266|4400|4800|5200|5600|6000|6400|7467|7500|8000)\b/gi) || [])
      .map((s) => s.replace(/\s+/g, '-').toUpperCase())
  )];
  const rawSpeedNums = [...new Set(
    (fullText.match(/\b(?:3200|3600|4000|4400|4800|5200|5600|6000|6400)\s*(?:MHz|MT\/s|speed)/gi) || [])
      .map((s) => s.match(/\d{4}/)[0] + ' MT/s')
  )];
  const busSupported = busMatches.length > 0
    ? `${busMatches.join(', ')}${rawSpeedNums.length ? ` (thực tế: ${rawSpeedNums.join(' / ')})` : ''}`
    : (rawSpeedNums.length ? rawSpeedNums.join(' / ') : (ramTypeMatch || 'Xem bảng tốc độ RAM trong datasheet'));

  const hasEcc = /\bECC\b/.test(fullText);
  const hasNonEcc = /\bnon-?ECC\b|\bnECC\b/i.test(fullText);
  const eccSupport = hasEcc && hasNonEcc
    ? 'Hỗ trợ cả RAM ECC và non-ECC (không lắp trộn lẫn 2 loại)'
    : hasEcc
      ? 'Hỗ trợ RAM ECC'
      : (isSolderedOnly ? 'Tích hợp On-Die ECC (nếu là DDR5/LPDDR5)' : 'Non-ECC Unbuffered (chuẩn phổ thông)');

  // M.2 detailed detection (count + form factor + PCIe Gen)
  const m2FormFactors = [...new Set(fullText.match(/\b(?:2280|2242|2230|22110)\b/g) || [])];
  const m2GenMatches = [...new Set(
    (fullText.match(/PCIe®?[-\s]*(?:Gen\s*)?[345](?:\.0)?\s*x?4/gi) || [])
      .map((s) => s.replace(/®/g, '').replace(/\s+/g, ' ').trim())
  )];
  const m2CountMatch = firstMatch(fullText, [
    /(\b\(?[1-4]\)?\s*x?\s*M\.2\s*(?:2280|2242|2230)?(?:\s+(?:storage|NVMe|PCIe|SSD|slots?))?)/i,
    /(?:up\s+to\s+\d+\s*TB\s+with\s+)(\d+\s*x?\s*M\.2[^\n;]{0,35})/i
  ]);
  const m2SlotsDetail = ssdUpgradable
    ? [
        m2CountMatch || ssdSlotMatch || 'Có khe M.2 NVMe',
        m2FormFactors.length ? `Kích thước: M.2 ${m2FormFactors.join(' / ')}` : '',
        m2GenMatches.length ? `Băng thông: ${m2GenMatches.slice(0, 2).join(', ')}` : ''
      ].filter(Boolean).join(' • ')
    : '0 khe M.2 (SSD hàn chết trên bo mạch)';

  // SATA ports & drive bays
  const sataPortMatch = firstMatch(fullText, [
    /(\b\(?[1-8]\)?\s*x?\s*(?:SATA\s*(?:III|3|6\s*Gb\/s|ports?)|(?:2\.5|3\.5)["”]\s*(?:SATA|HDD|SSD|drive\s+bays?))[^\n;]{0,65})/i,
    /(SATA\s+(?:Hard\s+Drives?|6Gb\/s|III)[^\n;]{0,70})/i,
    /(Internal\s+drive\s+bays?\s*[:|\t]\s*[^\n]{6,100})/i
  ]);
  const has35Bay = /3\.5["”]\s*(?:HDD|SATA|bay|internal)/i.test(fullText);
  const has25Bay = /2\.5["”]\s*(?:SSD|HDD|SATA|bay|internal)/i.test(fullText);
  const sataPortsDetail = sataPortMatch
    ? `${sataPortMatch}${has35Bay ? ' (hỗ trợ ổ 3.5" HDD)' : ''}${has25Bay ? ' (hỗ trợ ổ 2.5" SATA)' : ''}`
    : (isDesktop
      ? 'Hỗ trợ cổng SATA III 6Gb/s (kiểm tra số khay 3.5"/2.5" chi tiết trong datasheet)'
      : 'Không thấy khay 2.5" SATA (đa số laptop đời mới chỉ dùng khe M.2 NVMe)');

  // RAID support
  const raidMatches = [...new Set(
    (fullText.match(/\bRAID\s*(?:0|1|5|10)(?:\s*\/\s*(?:0|1|5|10))*/gi) || []).map((s) => s.toUpperCase())
  )];
  const raidSupport = raidMatches.length > 0
    ? `Hỗ trợ ${raidMatches.join(', ')}${/NVMe.*RAID|RAID.*NVMe/i.test(fullText) ? ' (cả SATA & NVMe)' : ''}`
    : 'Không công bố hỗ trợ RAID phần cứng';

  // PCIe Expansion Slots (extract all Slot 1:, Slot 2:, PCIe GenX x16/x4/x1 lines)
  const pcieSlotLines = [];
  const slotLineRx = /(?:Slot\s*\d+\s*:\s*PCIe[^\n]{4,80}|\b[1-4]x?\s+PCIe®?\s*(?:Gen\s*)?[345](?:\.0)?\s*x(?:16|8|4|1)[^\n;]{0,45})/gi;
  let sm;
  while ((sm = slotLineRx.exec(fullText)) !== null && pcieSlotLines.length < 6) {
    const cleaned = cleanExtractedValue(sm[0]);
    if (cleaned && !pcieSlotLines.includes(cleaned)) pcieSlotLines.push(cleaned);
  }
  const hasThunderbolt = /Thunderbolt™?\s*[345]/i.test(fullText);
  const has10GbE = /10\s*Gb(?:ps|E)\s*(?:Ethernet|LAN|NIC)/i.test(fullText);
  const has25GbE = /2\.5\s*Gb(?:ps|E)\s*(?:Ethernet|LAN)/i.test(fullText);
  const hasWifi = firstMatch(fullText, [/(Wi-?Fi\s*(?:7|6E|6)[^\n;,]{0,35})/i]);

  const gpuUpgradeDetail = isDesktop
    ? `Hỗ trợ gắn / nâng cấp Card đồ họa rời khe PCIe x16 (${gpu !== 'Đồ họa tích hợp / Xem trang chủ' ? 'tương thích ' + gpu : 'tùy công suất nguồn PSU & kích thước vỏ case'}).`
    : (hasThunderbolt
      ? 'GPU laptop hàn chết không thay được bên trong — nhưng có cổng Thunderbolt nên hỗ trợ gắn eGPU rời qua box.'
      : 'GPU tích hợp / hàn chết trên mainboard, không nâng cấp được GPU rời.');

  const networkIoParts = [
    hasWifi,
    has10GbE ? 'Hỗ trợ LAN 10GbE' : (has25GbE ? 'LAN 2.5GbE' : ''),
    hasThunderbolt ? 'Hỗ trợ Thunderbolt' : '',
    /Flex\s*I\/O/i.test(fullText) ? 'Khe mở rộng Flex I/O (DP / HDMI / USB-C / Serial / LAN)' : ''
  ].filter(Boolean);

  // Power / PSU options
  const psuWatts = [...new Set(
    (fullText.match(/\b(?:180|240|260|300|350|400|450|500|550|600|650|700|750|800|850|1000|1125|1200)\s*W\b/gi) || [])
      .map((s) => s.replace(/\s+/g, '').toUpperCase())
  )].sort((a, b) => parseInt(b, 10) - parseInt(a, 10));
  const hasGpuPowerPin = /(6\+2\s*(?:pin|graphics)|12VHPWR|8-?pin\s*PCIe)/i.test(fullText);

  const powerOptionsDetail = isDesktop
    ? (psuWatts.length > 0
      ? `Các mức nguồn PSU hỗ trợ: ${psuWatts.join(' / ')}${hasGpuPowerPin ? ' (có dây nguồn phụ PCIe cho GPU rời)' : ''}`
      : battery)
    : `${battery}${/USB-?C.*(?:PD|Power Delivery)|Power Delivery/i.test(fullText) ? ' • Hỗ trợ sạc USB-C PD' : ''}`;

  const deepAnalysis = {
    ram: {
      upgradable: ramUpgradable,
      slots: ramSlotMatch || (isSolderedOnly ? '0 khe trống (hàn chết trên mainboard)' : `Khe ${dimmLabel}`),
      type: upgrade.ramType,
      busSupported,
      eccSupport,
      maxCapacity: upgrade.ramMax,
      note: upgrade.ramNote
    },
    storage: {
      upgradable: ssdUpgradable,
      m2Slots: m2SlotsDetail,
      sataPorts: sataPortsDetail,
      raidSupport,
      maxCapacity: upgrade.ssdMax,
      note: upgrade.ssdNote
    },
    expansion: {
      pcieSlots: pcieSlotLines.length > 0
        ? pcieSlotLines
        : (isDesktop ? ['1x PCIe x16 cho GPU rời (xem thêm khe PCIe phụ trong datasheet)'] : ['Không có khe PCIe cắm card rời bên trong (dạng Laptop)']),
      gpuUpgrade: gpuUpgradeDetail,
      networkIo: networkIoParts.length > 0 ? networkIoParts.join(' • ') : ports
    },
    power: {
      options: powerOptionsDetail,
      note: isDesktop
        ? 'Lưu ý kiểm tra đúng công suất PSU đang lắp trên máy (VD: bản 350W chỉ nên gắn GPU <= 75W không nguồn phụ; bản 500W-700W gắn được RTX tầm trung/cao).'
        : 'Nên dùng đúng củ sạc công suất chuẩn của hãng để máy đạt hiệu năng tối đa.'
    }
  };

  const categoryView = buildComputerCategoryView(category, { cpu, gpu, ramDefault, storageDefault, display, ports, battery, weight }, upgrade, deepAnalysis);

  return {
    specs: { cpu, gpu, ramDefault, storageDefault, display, ports, battery, weight },
    upgrade,
    deepAnalysis,
    categoryView
  };
}

function buildComputerCategoryView(category, specs, upgrade, deep) {
  const isLaptop = category === 'Laptop';
  const ram = deep.ram || {};
  const st = deep.storage || {};
  const exp = deep.expansion || {};
  const pwr = deep.power || {};

  if (isLaptop) {
    return {
      cards: [
        {
          icon: '🧩',
          title: 'RAM Laptop',
          badge: upgrade.ramUpgradable ? 'Có thể nâng cấp' : 'Hàn chết / Cố định',
          badgeType: upgrade.ramUpgradable ? 'yes' : 'no',
          status: upgrade.ramUpgradable ? 'ok' : 'no',
          items: [
            ['Số khe cắm', ram.slots || upgrade.ramSlots],
            ['Chuẩn RAM', ram.type || upgrade.ramType],
            ['Bus hỗ trợ', ram.busSupported || upgrade.ramType],
            ['Tối đa', ram.maxCapacity || upgrade.ramMax]
          ],
          note: ram.note || upgrade.ramNote
        },
        {
          icon: '💾',
          title: 'Ổ cứng SSD / Lưu trữ',
          badge: upgrade.ssdUpgradable ? 'Có thể nâng cấp' : 'Hàn chết',
          badgeType: upgrade.ssdUpgradable ? 'yes' : 'no',
          status: upgrade.ssdUpgradable ? 'ok' : 'no',
          items: [
            ['Khe SSD M.2', st.m2Slots || upgrade.ssdSlots],
            ['Khay 2.5" SATA', st.sataPorts || 'Kiểm tra trong datasheet'],
            ['Dung lượng tối đa', st.maxCapacity || upgrade.ssdMax]
          ],
          note: st.note || upgrade.ssdNote
        },
        {
          icon: '🖥️',
          title: 'Màn hình & Đồ họa',
          badge: 'Hiển thị',
          badgeType: 'cat',
          items: [
            ['Màn hình', specs.display],
            ['Đồ họa / GPU', specs.gpu],
            ['Vi xử lý (CPU)', specs.cpu]
          ]
        },
        {
          icon: '🔋',
          title: 'Pin, Sạc & Di động',
          badge: 'Laptop',
          badgeType: 'brand',
          items: [
            ['Pin & Sạc', pwr.options || specs.battery],
            ['Cổng kết nối', specs.ports],
            ['Mạng / Không dây', exp.networkIo || 'Wi-Fi / Bluetooth'],
            ['Trọng lượng', specs.weight]
          ],
          note: pwr.note
        }
      ],
      specRows: [
        ['Vi xử lý (CPU)', specs.cpu],
        ['Đồ họa (GPU)', specs.gpu],
        ['RAM mặc định', specs.ramDefault],
        ['Lưu trữ mặc định', specs.storageDefault],
        ['Màn hình', specs.display],
        ['Cổng kết nối', specs.ports],
        ['Pin & Sạc', specs.battery],
        ['Trọng lượng', specs.weight]
      ],
      quickChips: [
        ['RAM mấy khe & bus?', 'Laptop này có mấy khe RAM, chuẩn DDR mấy, bus bao nhiêu và tối đa bao nhiêu GB?'],
        ['Gắn thêm SSD M.2?', 'Laptop có mấy khe SSD M.2 (2280 hay 2230) và gắn thêm được không?'],
        ['Pin & Sạc USB-C PD?', 'Pin máy bao nhiêu Wh và có hỗ trợ sạc qua cổng USB-C PD không?'],
        ['Cổng kết nối & Màn hình?', 'Máy có những cổng kết nối nào và màn hình tần số quét bao nhiêu Hz?']
      ]
    };
  }

  // PC / Workstation / Mainboard
  return {
    cards: [
      {
        icon: '🧩',
        title: 'Phân tích RAM',
        badge: upgrade.ramUpgradable ? 'Có thể nâng cấp' : 'Không nâng được',
        badgeType: upgrade.ramUpgradable ? 'yes' : 'no',
        status: upgrade.ramUpgradable ? 'ok' : 'no',
        items: [
          ['Số khe cắm', ram.slots || upgrade.ramSlots],
          ['Chuẩn RAM', ram.type || upgrade.ramType],
          ['Bus hỗ trợ', ram.busSupported || upgrade.ramType],
          ['ECC / Non-ECC', ram.eccSupport || 'Non-ECC'],
          ['Tối đa', ram.maxCapacity || upgrade.ramMax]
        ],
        note: ram.note || upgrade.ramNote
      },
      {
        icon: '💾',
        title: 'Lưu trữ (SSD M.2 & SATA)',
        badge: upgrade.ssdUpgradable ? 'Có thể nâng cấp' : 'Không nâng được',
        badgeType: upgrade.ssdUpgradable ? 'yes' : 'no',
        status: upgrade.ssdUpgradable ? 'ok' : 'no',
        items: [
          ['Khe SSD M.2', st.m2Slots || upgrade.ssdSlots],
          ['Cổng / Khay SATA', st.sataPorts || 'Kiểm tra trong datasheet'],
          ['Hỗ trợ RAID', st.raidSupport || 'Không công bố'],
          ['Dung lượng tối đa', st.maxCapacity || upgrade.ssdMax]
        ],
        note: st.note || upgrade.ssdNote
      },
      {
        icon: '🔌',
        title: 'Khe mở rộng PCIe & GPU',
        badge: 'Mở rộng',
        badgeType: 'cat',
        listTitle: 'Các khe PCIe:',
        listItems: exp.pcieSlots || [],
        items: [
          ['Nâng cấp GPU', exp.gpuUpgrade || specs.gpu],
          ['Mạng & I/O mở rộng', exp.networkIo || specs.ports]
        ]
      },
      {
        icon: '⚡',
        title: 'Nguồn (PSU) & Công suất',
        badge: 'Nguồn điện',
        badgeType: 'brand',
        items: [
          ['Tùy chọn Nguồn PSU', pwr.options || specs.battery],
          ['Trọng lượng / Form', specs.weight]
        ],
        note: pwr.note
      }
    ],
    specRows: [
      ['Vi xử lý / Core', specs.cpu],
      ['Đồ họa / GPU', specs.gpu],
      ['RAM mặc định', specs.ramDefault],
      ['Lưu trữ mặc định', specs.storageDefault],
      ['Xuất hình', specs.display],
      ['Cổng kết nối', specs.ports],
      ['Nguồn / TDP', specs.battery],
      ['Trọng lượng / Kích thước', specs.weight]
    ],
    quickChips: [
      ['RAM mấy khe & bus?', 'Máy này có mấy khe RAM, gắn được bus bao nhiêu và tối đa mấy GB?'],
      ['SSD M.2 & cổng SATA?', 'Máy có mấy khe SSD M.2 và có cổng SATA gắn thêm ổ cứng không?'],
      ['Khe PCIe & gắn GPU?', 'Máy có khe PCIe mở rộng và gắn thêm card GPU rời được không?'],
      ['Nguồn PSU bao nhiêu W?', 'Nguồn PSU công suất bao nhiêu W và cần lưu ý gì khi nâng cấp GPU?']
    ]
  };
}

function extractPrinterSpecs(modelCode, brand, fullText) {
  const lower = fullText.toLowerCase();

  const isLaser = /\b(laser|laserjet|lbp|toner|monochrome\s+laser)\b/i.test(`${modelCode} ${fullText}`);
  const isInkjet = /\b(inkjet|ecotank|pixma|deskjet|officejet|smart\s+tank|in\s+phun)\b/i.test(`${modelCode} ${fullText}`);
  const isColor = /\b(color\s+laser|colour|in\s+màu|cmyk|4-color|cyan.*magenta)\b/i.test(fullText);
  const tech = isLaser
    ? (isColor ? 'In Laser Màu' : 'In Laser Trắng Đen')
    : isInkjet
      ? (isColor ? 'In Phun Màu' : 'In Phun')
      : 'Xem công nghệ in tại trang chủ hãng';

  const printSpeed = firstMatch(fullText, [
    /(?:Print\s+speed(?:\s+black)?|Tốc\s+độ\s+in)\s*[:|\t\n]\s*([^\n;]{5,90})/i,
    /((?:Up\s+to\s+)?\d{1,3}\s*(?:ppm|pages?\s+per\s+minute|trang\/phút)[^\n;]{0,45})/i
  ]) || 'Xem chi tiết tại trang chủ hãng';

  const resolution = firstMatch(fullText, [
    /(?:Print\s+quality|Resolution|Độ\s+phân\s+giải)\s*[:|\t\n]\s*([^\n;]{5,90})/i,
    /(\b\d{3,4}\s*x\s*\d{3,4}\s*dpi[^\n;]{0,35})/i
  ]) || '600 x 600 dpi / 1200 x 1200 dpi (xem trang chủ)';

  const hasAutoDuplex = /\b(automatic\s+(?:2-sided|two-sided|duplex)|auto\s+duplex|in\s+2\s+mặt\s+tự\s+động|\d{3,4}d[nw]?)\b/i.test(`${modelCode} ${fullText}`);
  const hasManualDuplex = /\bmanual\s+duplex\b/i.test(lower);
  const duplexText = hasAutoDuplex
    ? 'Có — In 2 mặt tự động (Auto Duplex)'
    : hasManualDuplex
      ? 'In 2 mặt thủ công (Manual Duplex)'
      : 'In 1 mặt (kiểm tra thêm trong datasheet)';

  const functionsList = ['In (Print)'];
  if (/\b(scan|scanner|quét)\b/i.test(fullText)) functionsList.push('Scan');
  if (/\b(copy|copier|sao\s+chụp)\b/i.test(fullText)) functionsList.push('Copy');
  if (/\b(fax)\b/i.test(fullText)) functionsList.push('Fax');

  const paperSize = firstMatch(fullText, [
    /(?:Media\s+sizes\s+supported|Paper\s+size|Khổ\s+giấy)\s*[:|\t\n]\s*([^\n;]{4,100})/i,
    /(\bA[34](?:,\s*A[456]|,\s*B5|,\s*Letter|[^\n;]{0,50}))/i
  ]) || 'A4, A5, B5, Letter, Legal (xem trang chủ)';

  const paperTray = firstMatch(fullText, [
    /(?:Paper\s+handling\s+input|Input\s+capacity|Khay\s+giấy)\s*[:|\t\n]\s*([^\n;]{6,110})/i,
    /(\b\d{2,4}-sheet\s+(?:input\s+tray|tray|multipurpose)[^\n;]{0,55})/i
  ]) || 'Xem dung lượng khay giấy tại trang chủ';

  const toner = firstMatch(fullText, [
    /(?:Replacement\s+cartridges|Toner\s+cartridge|Cartridge|Hộp\s+mực)\s*[:|\t\n]\s*([^\n;]{5,120})/i,
    /((?:HP\s+\d{2,3}[A-Z]|Cartridge\s+\d{3}|Canon\s+\d{3}|TN-\d{4}|DR-\d{4}|Epson\s+\d{3}|003|057|303|151A|151X|76A|58A|26A)[^\n;]{0,55})/i
  ]) || 'Xem mã mực chính hãng trong link datasheet bên cạnh';

  const dutyCycle = firstMatch(fullText, [
    /(?:Duty\s+cycle(?:\s*\(monthly[^)]*\))?|Công\s+suất\s+in)\s*[:|\t\n]\s*([^\n;]{5,90})/i,
    /((?:Up\s+to\s+)?\d{1,3},\d{3}\s*pages[^\n;]{0,40})/i
  ]) || 'Xem công suất in khuyến nghị/tháng tại trang chủ';

  const connParts = [];
  if (/USB\s*2\.0|Hi-Speed\s+USB/i.test(fullText)) connParts.push('USB 2.0');
  if (/Ethernet|Gigabit|10\/100|RJ-?45|\d{3,4}[d]?n\b/i.test(`${modelCode} ${fullText}`)) connParts.push('LAN Ethernet');
  if (/Wi-?Fi|Wireless|802\.11|\d{3,4}[d]?w\b/i.test(`${modelCode} ${fullText}`)) connParts.push('Wi-Fi');
  if (/AirPrint|Mopria/i.test(fullText)) connParts.push('AirPrint / Mopria');
  const connectivity = connParts.length > 0 ? connParts.join(' • ') : 'USB (xem LAN/Wi-Fi trên trang chủ)';

  const osSupport = firstMatch(fullText, [
    /(?:Compatible\s+Operating\s+Systems|Hệ\s+điều\s+hành)\s*[:|\t\n]\s*([^\n;]{8,120})/i
  ]) || 'Windows 11 / 10, macOS (kiểm tra driver Linux trên trang chủ)';

  const weight = firstMatch(fullText, [
    /(?:Weight|Trọng\s+lượng)\s*[:|\t\n]\s*([^\n;]{4,60})/i,
    /(\b\d{1,2}(?:\.\d{1,2})?\s*kg\b)/i
  ]) || 'Xem chi tiết tại trang chủ';

  const categoryView = {
    cards: [
      {
        icon: '🖨️',
        title: 'Công nghệ & Tốc độ in',
        badge: isLaser ? 'Laser' : (isInkjet ? 'In phun' : 'Máy in'),
        badgeType: 'brand',
        status: 'ok',
        items: [
          ['Công nghệ in', tech],
          ['Chức năng', functionsList.join(' • ')],
          ['Tốc độ in', printSpeed],
          ['Độ phân giải', resolution],
          ['In 2 mặt (Duplex)', duplexText]
        ]
      },
      {
        icon: '📄',
        title: 'Khổ giấy & Khay giấy',
        badge: 'Giấy in',
        badgeType: 'cat',
        items: [
          ['Khổ giấy hỗ trợ', paperSize],
          ['Khay nạp giấy', paperTray],
          ['Trọng lượng máy', weight]
        ]
      },
      {
        icon: '🖋️',
        title: 'Hộp mực & Công suất',
        badge: 'Vật tư tiêu hao',
        badgeType: 'yes',
        status: 'ok',
        items: [
          ['Mã mực / Cartridge', toner],
          ['Công suất in/tháng', dutyCycle]
        ],
        note: 'Nên kiểm tra đúng mã mực chính hãng (bản thường A hay bản dung lượng cao X) trước khi đặt mua vật tư.'
      },
      {
        icon: '🔌',
        title: 'Kết nối & Hệ điều hành',
        badge: 'Kết nối',
        badgeType: 'brand',
        items: [
          ['Cổng kết nối', connectivity],
          ['Hệ điều hành hỗ trợ', osSupport]
        ]
      }
    ],
    specRows: [
      ['Công nghệ in', tech],
      ['Chức năng', functionsList.join(', ')],
      ['Tốc độ in', printSpeed],
      ['Độ phân giải', resolution],
      ['In 2 mặt tự động', duplexText],
      ['Khổ giấy hỗ trợ', paperSize],
      ['Khay giấy', paperTray],
      ['Mã hộp mực (Toner/Ink)', toner],
      ['Công suất in / tháng', dutyCycle],
      ['Cổng kết nối', connectivity],
      ['Trọng lượng', weight]
    ],
    quickChips: [
      ['Dùng hộp mực mã nào?', 'Máy in này dùng hộp mực mã nào, in được khoảng bao nhiêu trang?'],
      ['Có in 2 mặt & Wi-Fi không?', 'Máy có hỗ trợ in 2 mặt tự động (Duplex) và kết nối Wi-Fi / LAN không?'],
      ['Tốc độ in & khay giấy?', 'Tốc độ in bao nhiêu trang/phút và khay giấy chứa được bao nhiêu tờ?'],
      ['Hỗ trợ Windows / macOS?', 'Máy in này có driver cho Windows 11 và macOS không?']
    ]
  };

  return {
    specs: {
      cpu: tech,
      gpu: printSpeed,
      ramDefault: resolution,
      storageDefault: toner,
      display: paperSize,
      ports: connectivity,
      battery: dutyCycle,
      weight
    },
    upgrade: {
      ramUpgradable: false,
      ramType: 'Thiết bị máy in (không nâng cấp RAM như PC)',
      ramSlots: 'N/A',
      ramMax: 'N/A',
      ramNote: '',
      ssdUpgradable: false,
      ssdSlots: 'N/A',
      ssdMax: 'N/A',
      ssdNote: ''
    },
    deepAnalysis: { printer: { tech, printSpeed, resolution, duplexText, paperSize, paperTray, toner, dutyCycle, connectivity, osSupport } },
    categoryView
  };
}

function extractMonitorSpecs(modelCode, brand, fullText) {
  const size = firstMatch(fullText, [
    /(\b(?:21\.5|23\.8|24|24\.5|27|28|31\.5|32|34|38|43|49)(?:\.\d)?["”\s-]*(?:inch)?\b)/i
  ]) || 'Xem kích thước tại trang chủ';
  const resolution = firstMatch(fullText, [
    /(\b(?:1920\s*x\s*1080|2560\s*x\s*1440|3440\s*x\s*1440|3840\s*x\s*2160|5120\s*x\s*2160)[^\n;]{0,30})/i,
    /(\b(?:FHD|QHD|WQHD|4K\s*UHD|5K)\b)/i
  ]) || 'Xem độ phân giải tại trang chủ';
  const panel = firstMatch(fullText, [
    /(\b(?:Fast\s+IPS|Nano\s+IPS|IPS\s+Black|IPS|QD-?OLED|WOLED|OLED|Mini-?LED|VA|TN)\b[^\n;]{0,25})/i
  ]) || 'IPS / VA (xem trang chủ)';
  const refreshRate = firstMatch(fullText, [
    /(\b(?:60|75|100|120|144|165|170|180|240|360)\s*Hz\b)/i
  ]) || '60Hz / 75Hz (xem trang chủ)';
  const ports = firstMatch(fullText, [
    /((?:HDMI|DisplayPort|USB-?C)[^\n;]{8,120})/i
  ]) || 'HDMI / DisplayPort (xem trang chủ)';
  const vesa = /VESA\s*\d{2,3}\s*x\s*\d{2,3}/i.test(fullText)
    ? firstMatch(fullText, [/(VESA\s*\d{2,3}\s*x\s*\d{2,3}[^\n;]{0,20})/i])
    : 'VESA 100x100 (kiểm tra trang chủ)';

  const categoryView = {
    cards: [
      {
        icon: '🖥️',
        title: 'Tấm nền & Hiển thị',
        badge: 'Màn hình',
        badgeType: 'brand',
        status: 'ok',
        items: [
          ['Kích thước', size],
          ['Độ phân giải', resolution],
          ['Loại tấm nền', panel],
          ['Tần số quét', refreshRate]
        ]
      },
      {
        icon: '🔌',
        title: 'Cổng kết nối & Lắp đặt',
        badge: 'Kết nối',
        badgeType: 'cat',
        items: [
          ['Cổng tín hiệu', ports],
          ['Ngàm treo VESA', vesa]
        ]
      }
    ],
    specRows: [
      ['Kích thước', size],
      ['Độ phân giải', resolution],
      ['Tấm nền', panel],
      ['Tần số quét', refreshRate],
      ['Cổng kết nối', ports],
      ['Ngàm VESA', vesa]
    ],
    quickChips: [
      ['Có USB-C sạc Laptop không?', 'Màn hình này có cổng USB-C hỗ trợ xuất hình và sạc PD cho laptop không?'],
      ['Chuẩn màu & Tần số quét?', 'Độ phủ màu sRGB/DCI-P3 và tần số quét của màn hình này là bao nhiêu?'],
      ['Gắn được arm màn hình không?', 'Màn hình có hỗ trợ chuẩn ngàm VESA 100x100 để gắn arm không?']
    ]
  };

  return {
    specs: { cpu: panel, gpu: resolution, ramDefault: refreshRate, storageDefault: vesa, display: `${size} • ${resolution}`, ports, battery: 'Nguồn AC', weight: 'Xem trang chủ' },
    upgrade: { ramUpgradable: false, ramType: 'N/A', ramSlots: 'N/A', ramMax: 'N/A', ssdUpgradable: false, ssdSlots: 'N/A', ssdMax: 'N/A' },
    deepAnalysis: { monitor: { size, resolution, panel, refreshRate, ports, vesa } },
    categoryView
  };
}

function extractNetworkSpecs(modelCode, brand, fullText) {
  const wifiStd = firstMatch(fullText, [
    /((?:Wi-?Fi\s*(?:7|6E|6|5)|802\.11(?:be|ax|ac))[^\n;]{0,55})/i
  ]) || 'Xem chuẩn mạng tại trang chủ';
  const ports = firstMatch(fullText, [
    /(\b\d+\s*x?\s*(?:10G|2\.5G|Gigabit|10\/100\/1000|SFP\+?)[^\n;]{0,90})/i
  ]) || 'Xem số cổng LAN/WAN/SFP tại trang chủ';
  const poe = /PoE\+?\+?/i.test(fullText)
    ? firstMatch(fullText, [/(PoE\+?\+?[^\n;]{0,55})/i])
    : 'Không công bố PoE';

  const categoryView = {
    cards: [
      {
        icon: '📡',
        title: 'Hiệu năng & Chuẩn mạng',
        badge: 'Thiết bị mạng',
        badgeType: 'brand',
        status: 'ok',
        items: [
          ['Chuẩn Wi-Fi / Tốc độ', wifiStd],
          ['Cổng LAN / WAN / SFP', ports],
          ['Hỗ trợ PoE', poe]
        ]
      }
    ],
    specRows: [
      ['Chuẩn Wi-Fi / Mạng', wifiStd],
      ['Cổng kết nối', ports],
      ['Hỗ trợ PoE', poe]
    ],
    quickChips: [
      ['Cổng LAN tốc độ mấy Gbps?', 'Thiết bị này có bao nhiêu cổng LAN/WAN và tốc độ 1Gbps hay 2.5Gbps?'],
      ['Chịu tải bao nhiêu user?', 'Thiết bị chịu tải tối đa khoảng bao nhiêu thiết bị kết nối cùng lúc?']
    ]
  };

  return {
    specs: { cpu: wifiStd, gpu: poe, ramDefault: ports, storageDefault: 'N/A', display: 'N/A', ports, battery: 'Adapter / PoE', weight: 'Xem trang chủ' },
    upgrade: { ramUpgradable: false, ramType: 'N/A', ramSlots: 'N/A', ramMax: 'N/A', ssdUpgradable: false, ssdSlots: 'N/A', ssdMax: 'N/A' },
    deepAnalysis: { network: { wifiStd, ports, poe } },
    categoryView
  };
}

function getLookupQaContext(id) {
  const direct = lookupContextById.get(id);
  if (direct && direct.expiresAt > Date.now()) return direct.context;
  if (direct) lookupContextById.delete(id);
  for (const cached of lookupCache.values()) {
    if (cached.expiresAt > Date.now() && cached.value.device?.id === id) {
      const context = { device: cached.value.device, documents: cached.documents };
      lookupContextById.set(id, { context, expiresAt: cached.expiresAt });
      return context;
    }
  }
  return null;
}

function pageMatchesModel(page, model) {
  const parts = model.toLowerCase().match(/[a-z0-9]+/g) || [];
  if (!parts.length || !/\d/.test(model)) return false;
  const rx = new RegExp(`(?:^|[^a-z0-9-])${parts.join('[ -]*')}(?![a-z0-9-])`, 'i');
  const location = page.url.replace(/[/?_=&.]+/g, ' ');
  return rx.test(`${page.pageTitle} ${location}`) || (page.isPdf && rx.test(page.bodyText.slice(0, 430)));
}

async function lookupOfficialSpecs(modelCode, explicitBrand = 'auto', { evidenceOnly = false } = {}) {
  const cleanCode = normalizeQuery(modelCode);
  const cacheKey = `${evidenceOnly ? 'qa' : 'lookup'}::${explicitBrand || 'auto'}::${cleanCode.toLowerCase()}`;
  const cached = lookupCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return evidenceOnly ? { device: cached.value.device, qaDocuments: cached.documents } : cached.value;
  if (cached) lookupCache.delete(cacheKey);
  if (!cleanCode) {
    throw new Error('Vui lòng nhập mã thiết bị hoặc tên model.');
  }

  const brand = detectBrand(cleanCode, explicitBrand);
  const brandCfg = brand ? BRAND_CONFIG[brand] : null;
  const prelimCat = detectCategory(cleanCode, '');

  // Build category-tailored official search queries
  const catKeywords = prelimCat === 'Máy in'
    ? 'specifications datasheet toner print speed duplex'
    : prelimCat === 'Màn hình'
      ? 'specifications panel resolution refresh rate ports'
      : prelimCat === 'Thiết bị mạng / NAS'
        ? 'specifications datasheet ports throughput wifi'
        : 'specifications memory slots storage M.2';

  const quotedCode = `"${cleanCode}"`;
  const officialSiteQuery = brandCfg
    ? `${quotedCode} specifications (${brandCfg.domains.map((d) => `site:${d}`).join(' OR ')})`
    : `${quotedCode} official ${catKeywords}`;

  const generalQuery = `${cleanCode} ${brand || ''} ${catKeywords}`;

  // Run searches in parallel
  const [bingOfficial, ddgOfficial, ddgGeneral] = await Promise.all([
    searchBingHtml(officialSiteQuery),
    searchDuckDuckGoLite(officialSiteQuery),
    searchDuckDuckGoLite(generalQuery)
  ]);

  // Merge and deduplicate search results
  const seen = new Set();
  const allResults = [];
  for (const item of [...bingOfficial, ...ddgOfficial, ...ddgGeneral]) {
    if (!item.url || seen.has(item.url)) continue;
    seen.add(item.url);
    allResults.push({
      ...item,
      isOfficial: isOfficialUrl(item.url, brand)
    });
  }

  // Sort official manufacturer URLs first
  allResults.sort((a, b) => Number(b.isOfficial) - Number(a.isOfficial));

  // Scrape top 1 official PDF datasheet (richest specs!) + top 2 HTML pages in parallel
  const eligible = evidenceOnly ? allResults.filter((r) => r.isOfficial) : allResults;
  const officialPdf = eligible.find((p) => p.isOfficial && /\.pdf(\?|$)/i.test(p.url));
  const htmlPages = eligible.filter((p) => !/\.pdf(\?|$)/i.test(p.url)).slice(0, 2);
  const pagesToScrape = [officialPdf, ...htmlPages].filter(Boolean);
  const scrapedPages = (await Promise.all(pagesToScrape.map((p) => scrapePageContent(p.url)))).filter(Boolean);

  // Put PDF datasheet text FIRST so structured specs from official PDFs take priority
  scrapedPages.sort((a, b) => Number(Boolean(b.isPdf)) - Number(Boolean(a.isPdf)));

  const documents = scrapedPages.filter((page) => {
    const matchUrl = (url) => {
      try {
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && (brandCfg
          ? brandCfg.domains.some((domain) => parsed.hostname === domain || parsed.hostname.endsWith(`.${domain}`))
          : isOfficialUrl(url));
      } catch { return false; }
    };
    return matchUrl(page.url) && matchUrl(page.finalUrl) && pageMatchesModel({ ...page, url: page.finalUrl }, cleanCode);
  }).map((page) => ({
    url: page.finalUrl,
    title: page.pageTitle,
    // Keep both table rows and prose: many current manufacturer pages render
    // specs as cards rather than HTML tables.
    text: [page.kvText, page.bodyText].filter(Boolean).join('\n').slice(0, 60000)
  })).filter((page) => page.text);

  if (evidenceOnly) {
    const device = documents.length ? { name: cleanCode, modelCodes: [cleanCode], brand, source: 'official-lookup' } : null;
    if (lookupCache.size >= 100) lookupCache.delete(lookupCache.keys().next().value);
    lookupCache.set(cacheKey, { value: { device }, documents, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
    if (device) lookupContextById.set(device.id, { context: { device, documents }, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
    return { device, qaDocuments: documents };
  }

  const titleBlob = allResults.slice(0, 5).map((r) => r.title).join(' ');
  const snippetBlob = allResults.slice(0, 8).map((r) => `${r.title} - ${r.snippet}`).join('\n');
  const kvBlob = scrapedPages.map((p) => p.kvText).filter(Boolean).join('\n');
  const pageBlob = scrapedPages.map((p) => `${p.pageTitle}\n${p.metaDesc}\n${p.bodyText}`).join('\n');
  const combinedText = `${pageBlob}\n${snippetBlob}`;

  const category = detectCategory(cleanCode, titleBlob);
  const fullBlob = `${kvBlob}\n${combinedText}`;
  const extracted =
    category === 'Máy in'
      ? extractPrinterSpecs(cleanCode, brand, fullBlob)
      : category === 'Màn hình'
        ? extractMonitorSpecs(cleanCode, brand, fullBlob)
        : category === 'Thiết bị mạng / NAS'
          ? extractNetworkSpecs(cleanCode, brand, fullBlob)
          : extractSpecsFromText(cleanCode, brand, category, combinedText, kvBlob);

  // Build direct official manufacturer lookup links
  const directLinks = [];
  if (brandCfg) {
    directLinks.push({
      label: `Tra cứu trực tiếp trên trang chủ ${brand}`,
      url: brandCfg.directSearch(cleanCode)
    });
  }
  if (['Laptop', 'PC / Mini PC', 'Mainboard'].includes(category)) {
    directLinks.push({
      label: 'Kiểm tra tương thích RAM/SSD trên Crucial',
      url: `https://www.crucial.com/search?q=${encodeURIComponent(cleanCode)}`
    });
  }
  directLinks.push({
    label: 'Tìm datasheet chính hãng trên Google',
    url: `https://www.google.com/search?q=${encodeURIComponent(officialSiteQuery)}`
  });

  const bestOfficial = allResults.find((r) => r.isOfficial) || allResults[0];
  const rawTitle = bestOfficial ? bestOfficial.title.replace(/\s*[-|–].*$/, '').trim() : '';
  const codeWord = cleanCode.split(/\s+/)[0].toLowerCase();
  const titleLooksValid = rawTitle.length > 4 && rawTitle.length < 85 && rawTitle.toLowerCase().includes(codeWord) && !/\bpdf\s*overview\b/i.test(rawTitle);
  const inferredName = titleLooksValid ? rawTitle : `${brand && !cleanCode.toLowerCase().startsWith(brand.toLowerCase()) ? brand + ' ' : ''}${cleanCode}`;

  const deviceCandidate = {
    id: `${(brand || 'device').toLowerCase()}-${cleanCode.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`,
    name: inferredName.length > 4 && inferredName.length < 90 ? inferredName : `${brand ? brand + ' ' : ''}${cleanCode}`,
    brand: brand || 'Khác',
    category,
    modelCodes: [cleanCode],
    releaseYear: new Date().getFullYear(),
    officialUrl: (bestOfficial && bestOfficial.url) || (brandCfg ? brandCfg.directSearch(cleanCode) : ''),
    specs: extracted.specs,
    upgrade: extracted.upgrade,
    deepAnalysis: extracted.deepAnalysis,
    categoryView: extracted.categoryView,
    rawSpecText: fullBlob.slice(0, 12000),
    source: 'official-lookup'
  };

  const aiRes = await extractDeviceSpecsWithAI(
    cleanCode,
    brand,
    deviceCandidate,
    `${kvBlob}\n${combinedText}`,
    allResults.slice(0, 6)
  );

  const result = {
    query: cleanCode,
    detectedBrand: brand || 'Tự động (chưa xác định hãng)',
    device: aiRes.device,
    officialLinks: allResults.slice(0, 6),
    directLinks,
    scrapedCount: scrapedPages.length,
    aiMeta: {
      used: aiRes.used,
      routedVia: aiRes.routedVia || null,
      latencyMs: aiRes.latencyMs || null,
      failoverCount: aiRes.failoverCount || 0,
      failedProviders: aiRes.failedProviders || [],
      fallbackReason: aiRes.fallbackReason || null
    }
  };
  if (lookupCache.size >= 100) lookupCache.delete(lookupCache.keys().next().value);
  lookupCache.set(cacheKey, { value: result, documents, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
  lookupContextById.set(result.device.id, { context: { device: result.device, documents }, expiresAt: Date.now() + LOOKUP_CACHE_TTL_MS });
  return result;
}

module.exports = {
  BRAND_CONFIG,
  detectBrand,
  lookupOfficialSpecs,
  getLookupQaContext
};
