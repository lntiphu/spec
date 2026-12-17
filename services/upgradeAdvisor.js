const { lookupOfficialSpecs } = require('./officialScraper');
const { selectAnswerEvidence } = require('./llmClient');

const UNKNOWN = 'Mình chưa có đủ dữ liệu để xác nhận thông số bạn hỏi.';
const ASK_MODEL = 'Mình chưa xác định được đúng thiết bị. Bạn gửi mã model đầy đủ (SKU) ghi trên tem máy nhé.';

function normalize(value) {
  return String(value || '').normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/đ/g, 'd')
    // Common Vietnamese/English variants used in hardware questions.
    .replace(/m\.2/g, ' m2 ').replace(/so[- ]?dimm/g, ' sodimm ')
    .replace(/wi[- ]?fi/g, ' wifi ').replace(/bluetooth/g, ' bluetooth ')
    .replace(/o cung|ổ cứng/g, ' storage ').replace(/bo nho|bộ nhớ/g, ' ram ')
    .replace(/khe cam|khe gan|khe mo rong/g, ' slot ')
    .replace(/toi da|tối đa/g, ' max ').replace(/bao nhieu/g, ' howmany ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

function modelText(value) {
  return String(value || '').normalize('NFKC').toLowerCase().replace(/[–—−]/g, '-');
}

function modelMentioned(question, alias) {
  const compact = modelText(alias).replace(/\b(16|32|64)\s*gb\b/gi, '');
  const tokens = compact.match(/[a-z0-9]+/g) || [];
  if (tokens.join('').length < 4 || !/\d/.test(tokens.join(''))) return false;
  const q = modelText(question).replace(/[–—−]/g, '-');
  const pattern = tokens.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[ _-]*');
  return new RegExp(`(?:^|[^a-z0-9])${pattern}(?![a-z0-9])`, 'i').test(q) ||
    q.replace(/[^a-z0-9]/gi, '').includes(tokens.join(''));
}

function findMatchingDevices(question, devices) {
  const nq = normalize(question);
  return devices
    .map((d) => {
      const aliases = [d.name, ...(Array.isArray(d.modelCodes) ? d.modelCodes : [])].filter(Boolean);
      const exact = aliases.some((alias) => modelMentioned(question, alias));
      const nameTokens = normalize(d.name).split(' ').filter((t) => t.length >= 3);
      const tokenHits = nameTokens.filter((t) => nq.includes(t)).length;
      return { d, score: exact ? 1000 : tokenHits >= 2 ? tokenHits * 10 : 0 };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ d }) => d);
}

function extractModels(question) {
  // Product-shaped identifiers only. RAM standards, port sizes and quantities are not model codes.
  const pattern = /\b(?:(?:thinkpad\s+)?[teplx]\d{2}s?\s*(?:gen\s*\d+)?|(?:latitude|inspiron|precision|optiplex|probook|elitebook|rog strix|nitro|legion|loq|modern|zbook|zenbook|vivobook|macbook air|macbook pro|hp z[248](?: tower| sff)?)\s+[a-z0-9]{2,}(?:[- ][a-z0-9]*\d[a-z0-9]*)?|(?:rtx|gtx|rx|core i[3579]|ryzen|m[1-4])\s*[a-z0-9-]{2,}|[a-z]{1,8}\d{2,}[a-z0-9]*(?:[- ][a-z0-9]+)*|\d{2}[a-z]{2,}[a-z0-9]*(?:-[a-z0-9]+)*)\b/gi;
  return (modelText(question).match(pattern) || []).filter((id) => !/^(?:ddr[345]|lpddr[345]x?|pcie|sata|usb|hdmi|wifi|nvme|raid|gen|[mg]hz|\d+(?:gb|tb|mt|mhz|wh|hz)|i[3579]-|rtx\d|gtx\d|fhd|wuxga)/i.test(id));
}

// Catalog fields are separate facts: installed capacity, totals and spare slots are not interchangeable.
const FIELDS = [
  ['ramType', 'Chuẩn RAM', 'upgrade', /\b(?:chuan|loai|the he) ram\b|\bram (?:chuan|loai) (?:gi|nao)\b|\bram (?:gi|nao)\b/, /\b(?:memory type|ddr[345]|lpddr[345]x?|so dimm|sodimm)\b/],
  ['ramSlots', 'Khe RAM', 'upgrade', /\b(?:may|bao nhieu|so) khe ram\b|\bkhe ram (?:may|bao nhieu)\b/, /\b(?:memory slots?|so dimm slots?|sodimm slots?|onboard memory|soldered)\b/],
  ['ramMax', 'Dung lượng RAM tối đa', 'upgrade', /\bram\b.*\btoi da\b|\btoi da\b.*\bram\b/, /\b(?:maximum memory|max memory|memory max|up to \d+ gb (?:of )?(?:memory|ram|ddr))\b/],
  ['ramNote', 'Khả năng nâng cấp RAM', 'upgrade', /\b(?:nang cap|gan them|lap(?: them)?|them)\b.*\bram\b|\bram\b.*\b(?:nang cap|duoc khong|gan them|lap)\b/, /\b(?:upgrade|add|install|replace).*(?:ram|memory)|(?:ram|memory).*(?:upgrade|replace)\b/],
  ['ramDefault', 'RAM theo cấu hình', 'specs', /\bram\s+(?:mac dinh|goc|theo may)\b/, /\b(?:installed memory|standard memory)\b/],
  ['ssdSlots', 'Khe lưu trữ', 'upgrade', /\b(?:may|bao nhieu|so) khe (?:ssd|m 2)\b|\b(?:chuan|loai|khe) ssd\b|\bssd (?:chuan|loai) (?:gi|nao)\b/, /\b(?:storage slots?|ssd slots?|m 2|sata|nvme)\b/],
  ['ssdMax', 'Dung lượng lưu trữ tối đa', 'upgrade', /\b(?:ssd|luu tru)\b.*\btoi da\b|\btoi da\b.*\b(?:ssd|luu tru)\b/, /\b(?:max storage|maximum storage|storage support|up to \d+ tb)\b/],
  ['ssdNote', 'Khả năng nâng cấp SSD', 'upgrade', /\b(?:nang cap|gan them|lap(?: them)?|them)\b.*\b(?:ssd|o cung|luu tru)\b|\b(?:ssd|o cung).*\b(?:duoc khong|nang cap)\b/, /\b(?:upgrade|add|install|replace).*(?:ssd|storage)|(?:ssd|storage).*(?:upgrade|replace)\b/],
  ['storageDefault', 'Ổ lưu trữ theo cấu hình', 'specs', /\b(?:ssd|o cung)\s+(?:mac dinh|goc|theo may)\b/, /\b(?:installed storage|standard storage)\b/],
  ['cpu', 'CPU', 'specs', /\b(?:cpu|vi xu ly|chip)\b/, /\b(?:processor|cpu)\b/],
  ['gpu', 'GPU theo cấu hình', 'specs', /\b(?:gpu|card do hoa|vga)\b/, /\b(?:gpu|graphics)\b/],
  ['display', 'Màn hình', 'specs', /\b(?:man hinh|do phan giai)\b/, /\b(?:display|panel|resolution)\b/],
  ['ports', 'Cổng kết nối', 'specs', /\b(?:cong ket noi|cong gi|nhung cong nao|cong lan|cong mang|co lan|co wifi|wifi|usb|bluetooth|ket noi)\b/, /\b(?:ports|connectors|lan|ethernet|rj[- ]?45|wi[- ]?fi|wifi|usb|bluetooth|network)\b/],
  ['battery', 'Pin / Sạc', 'specs', /\b(?:pin|sac)\b/, /\b(?:battery|power adapter|ac adapter)\b/],
  ['weight', 'Trọng lượng', 'specs', /\b(?:trong luong|can nang|nang bao nhieu|nang may kg)\b/, /\b(?:weight|weighs)\b/]
];
const TOPICS = [
  [/\b(?:ram|ddr[345]|lpddr[345]x?|ecc|bus|dimm)\b/, /\b(?:memory|ram|ddr[345]|lpddr[345]x?|ecc|dimm|mt s)\b/, ['ramType', 'ramSlots', 'ramMax', 'ramDefault']],
  [/\b(?:ssd|hdd|nvme|sata|m 2|raid|luu tru|o cung)\b/, /\b(?:ssd|storage|m 2|nvme|sata|raid|hdd)\b/, ['ssdSlots', 'ssdMax', 'storageDefault']],
  [/\b(?:usb|hdmi|thunderbolt|displayport|lan|wifi|bluetooth|cong ket noi)\b/, /\b(?:ports?|usb|hdmi|thunderbolt|displayport|lan|wi fi|wifi|bluetooth)\b/, ['ports']],
  [/\b(?:gpu|vga|pcie|card do hoa|rtx|egpu)\b/, /\b(?:pcie|pci express|graphics|gpu|expansion slots?)\b/, ['gpu']],
  [/\b(?:psu|nguon|cong suat|pin|sac)\b/, /\b(?:power supply|battery|adapter|watt|\d+ ?w)\b/, ['battery']]
];

function usable(value) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 320) return false;
  const n = normalize(value);
  if (/^(?:n a|na|null|tuy model|tuy phien ban)$/.test(n)) return false;
  // Keep concrete interface/spec tokens even when the extractor appends a
  // caveat such as "xem chi tiet tai trang chu".
  const hasConcrete = /\b(?:usb|lan|ethernet|rj ?45|wifi|bluetooth|hdmi|displayport|thunderbolt|m2|sata|nvme|ddr[345]|so dimm|dimm|\d+ ?gb|\d+ ?tb|wh|hz|kg|ppm|duplex|toner|a4|a3|pci ?e|core|ryzen|rtx|laser)\b/.test(n);
  if (hasConcrete) return true;
  return !/\b(?:chua ro|chua xac dinh|chua co du lieu|dang cap nhat|khong ro|khong gioi han|xem trang chu|undefined|unknown|not specified|not available|thuc te)\b/.test(n);
}

function safeUrl(url) {
  try { return new URL(url).protocol === 'https:' ? url : null; } catch { return null; }
}

function catalogEvidence(device, keys) {
  if (!device) return [];
  // Saved lookup summaries can contain inferred fields. Use their source pages, not the summary.
  return FIELDS.flatMap(([key, label, section]) => {
    const value = device[section]?.[key];
    if (!keys.has(key) || !usable(value)) return [];
    // These families ship with different memory boards: require documentation for the specific SKU.
    if (['ramType', 'ramMax'].includes(key) && /\b(?:an515 58|latitude 5440|t14 gen 4|rog strix g16)\b/.test(normalize(device.name))) return [];
    if (/\b(?:tuy|hoac|ban chip|tuy chon)\b/.test(normalize(value))) return [];
    // Do not infer free slots from a product-family entry or quote its assumed slot occupancy.
    const text = key === 'ramSlots' || key === 'ssdSlots'
      ? value.replace(/\s*\([^)]*(?:trống|đang dùng|đang gắn|đã lắp)[^)]*\)/gi, '')
      : value;
    if ((key === 'ramSlots' || key === 'ssdSlots') && /\b(?:trong|dang gan|dang dung|da lap)\b/.test(normalize(text))) return [];
    return [{ key, label, text, source: { label: device.source === 'official-lookup' ? 'Trang hãng đã tra cứu' : 'Thư viện thông số', url: safeUrl(device.officialUrl) } }];
  });
}

function documentEvidence(question, documents, keywords) {
  const words = new Set(normalize(question).split(' ').filter((w) => w.length >= 3 && !/^(?:khong|duoc|bao|nhieu|may|nay|giup|kiem|tra|cho|nhat|hai)$/.test(w)));
  const seen = new Set();
  const hits = [];
  for (const doc of documents || []) {
    if (!safeUrl(doc.url)) continue;
    const parts = doc.text.split(/\r?\n/).flatMap((line) => line.length <= 320 ? [line] : line.match(/.{1,280}(?:\s|$)/g) || []);
    for (const value of parts) {
      const text = value.trim();
      const norm = normalize(text);
      if (text.length < 12 || !usable(text) || seen.has(norm) || !keywords.some((re) => re.test(norm))) continue;
      seen.add(norm);
      const score = norm.split(' ').filter((word, i, all) => words.has(word) && all.indexOf(word) === i).length;
      hits.push({ label: '', text, score, source: { label: doc.title || 'Tài liệu hãng', url: doc.url } });
    }
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 20);
}

function formatResult(items, device, aiMeta) {
  const sources = [...new Map(items.map(({ source }) => [source.url || source.label, source])).values()];
  return {
    status: 'answered',
    answer: items.map(({ label, text }) => label ? `**${label}:** ${text}` : `- ${text}`).join('\n'),
    deviceName: device.name,
    sources,
    aiMeta
  };
}

function abstain(message = UNKNOWN) {
  return { status: message === ASK_MODEL ? 'needs_model' : 'unknown', answer: message, sources: [], aiMeta: { used: false } };
}

function directIntentAnswer(question, device) {
  if (!device) return null;
  const q = normalize(question);
  const specs = device.specs || {};
  const upgrade = device.upgrade || {};
  const printer = device.deepAnalysis?.printer || {};
  const source = { label: device.source === 'official-lookup' ? 'Dữ liệu thiết bị đã tra cứu' : 'Thư viện thiết bị', url: safeUrl(device.officialUrl) };
  const items = [];
  const add = (label, value) => {
    if (usable(String(value || '')) && !items.some((item) => item.label === label)) items.push({ label, text: String(value), source });
  };

  // Collect every matching intent so one question can ask several things.
  if (/\b(?:cong lan|cong mang|cong gi|nhung cong nao|lan|ethernet|rj ?45|wifi|wi fi|usb|bluetooth|hdmi|displayport|thunderbolt|cong ket noi|ket noi)\b/.test(q)) add('Cổng kết nối', specs.ports);
  if (/\b(?:pin|sac|adapter|nguon|psu|cong suat)\b/.test(q)) add('Pin / Nguồn / Sạc', specs.battery);
  if (/\b(?:man hinh|do phan giai|resolution|display|tan so quet|hz)\b/.test(q)) add('Màn hình', specs.display);
  if (/\b(?:cpu|vi xu ly|processor|chip)\b/.test(q)) add('CPU', specs.cpu);
  if (/\b(?:gpu|vga|card do hoa|graphics)\b/.test(q)) add('GPU', specs.gpu);
  if (/\b(?:ram|bo nho)\b/.test(q)) {
    if (/\b(?:khe|slot|bao nhieu|howmany)\b/.test(q)) add('Khe RAM', upgrade.ramSlots);
    if (/\b(?:chuan|loai|ddr|bus|toc do)\b/.test(q)) add('Chuẩn RAM', upgrade.ramType || specs.ramDefault);
    if (/\b(?:toi da|max)\b/.test(q)) add('RAM tối đa', upgrade.ramMax);
    if (/\b(?:nang cap|gan them|lap them|duoc khong|thay)\b/.test(q)) add('Khả năng nâng cấp RAM', upgrade.ramNote || upgrade.ramMax);
    if (!items.length) add('RAM theo cấu hình', specs.ramDefault || upgrade.ramType);
  }
  if (/\b(?:ssd|o cung|storage|luu tru|m2|sata|nvme)\b/.test(q)) {
    if (/\b(?:khe|slot|gan|lap|them|nang cap|duoc khong|thay)\b/.test(q)) add('Khe / nâng cấp lưu trữ', upgrade.ssdNote || upgrade.ssdSlots);
    if (/\b(?:toi da|max)\b/.test(q)) add('Dung lượng lưu trữ tối đa', upgrade.ssdMax);
    if (!items.length) add('Lưu trữ theo cấu hình', specs.storageDefault || upgrade.ssdSlots);
  }
  if (/\b(?:can nang|trong luong|nang bao nhieu|bao nhieu kg)\b/.test(q)) add('Trọng lượng', specs.weight);
  if (/\b(?:muc|toner|cartridge|hop muc)\b/.test(q)) add('Hộp mực / Toner', printer.toner || specs.storageDefault);
  if (/\b(?:in 2 mat|duplex|hai mat)\b/.test(q)) add('In hai mặt', printer.duplexText || specs.ports);
  if (/\b(?:toc do in|ppm|trang phut)\b/.test(q)) add('Tốc độ in', printer.printSpeed || specs.gpu);
  if (/\b(?:khay giay|kho giay|a4|a3)\b/.test(q)) add('Giấy / Khay giấy', printer.paperTray || printer.paperSize || specs.display);

  if (/\b(?:thong so|cau hinh|chi tiet|tong quan|may nay co gi)\b/.test(q)) {
    add('CPU', specs.cpu); add('GPU', specs.gpu); add('RAM', specs.ramDefault);
    add('Lưu trữ', specs.storageDefault); add('Cổng kết nối', specs.ports);
  }
  return items.length ? formatResult(items.slice(0, 6), device, { used: false }) : null;
}

async function answerUpgradeQuestion(question, devices, context = null, dependencies = {}) {
  const q = normalize(question);
  const lookup = dependencies.lookup || lookupOfficialSpecs;
  const select = dependencies.select || selectAnswerEvidence;
  let device = context?.device || null;
  let documents = context?.documents || [];
  const matches = findMatchingDevices(question, devices);
  const explicitModels = extractModels(question);
  if (context?.device && (matches.some((d) => d.id !== device.id && !d.modelCodes?.some((code) => modelMentioned(device.name, code) || device.modelCodes?.some((alias) => modelMentioned(alias, code)))) || explicitModels.some((id) => ![device.name, ...(device.modelCodes || [])].some((alias) => modelMentioned(alias, id) || modelMentioned(id, alias))))) {
    return abstain('Câu hỏi có nhắc đến model khác. Bạn dùng Hỏi đáp nâng cao và nhập đúng mã máy cần kiểm tra nhé.');
  }
  if (!device && matches.length > 1) {
    const names = matches.slice(0, 5).map((d) => `- ${d.name}`).join('\n');
    return abstain(`Mình tìm thấy nhiều thiết bị phù hợp:\n${names}\nBạn gửi thêm mã model/SKU chính xác nhé.`);
  }
  if (!device && matches.length === 1) {
    const match = matches[0];
    if (explicitModels.some((id) => ![match.name, ...(match.modelCodes || [])].some((alias) => modelMentioned(alias, id) || modelMentioned(id, alias)))) return abstain(ASK_MODEL);
    if (/\bt14 gen 4\b/.test(q) && !/\bintel\b/.test(q) && !(match.modelCodes || []).some((code) => /^21/i.test(code) && modelMentioned(question, code))) return abstain(ASK_MODEL);
    device = match;
  }

  // Once the device is known, answer supported natural-language intents
  // before the stricter evidence routing below.
  if (device) {
    const immediate = directIntentAnswer(question, device);
    if (immediate) return immediate;
  }

  let requested = FIELDS.filter(([, , , re]) => re.test(q));
  // Short, natural follow-ups such as "có cổng LAN không?" often omit the
  // word "cổng kết nối". Treat common interface names as a ports request.
  if (!requested.some(([key]) => key === 'ports') &&
      /\b(?:lan|ethernet|rj ?45|wifi|wi fi|usb|bluetooth|hdmi|displayport|thunderbolt)\b/.test(q)) {
    requested = [...requested, FIELDS.find(([key]) => key === 'ports')];
  }
  const topics = TOPICS.filter(([re]) => re.test(q));
  if (!requested.length && /\b(?:lan|ethernet|rj ?45|wifi|wi fi|usb|bluetooth|hdmi|displayport|thunderbolt)\b/.test(q)) {
    requested = [FIELDS.find(([key]) => key === 'ports')];
  }
  const keywords = [...requested.map(([, , , , re]) => re), ...topics.map(([, re]) => re)];
  if (!device && explicitModels.length !== 1) {
    const suggestions = devices.slice(0, 4).map((d) => `- ${d.name}`).join('\n');
    return abstain(`Bạn cho mình tên hoặc mã model cụ thể của thiết bị nhé. Ví dụ:\n${suggestions}`);
  }
  if (!keywords.length) return abstain();
  if (!device) {
    try {
      const found = await lookup(device?.modelCodes?.[0] || explicitModels[0], device?.brand || 'auto', { evidenceOnly: true });
      device = found.device;
      documents = found.qaDocuments;
    } catch { return abstain(); }
  }
  if (!device) return abstain();

  // Fast path: only literal field requests. Never use a listed configuration to conclude part compatibility.
  const complex = /\b(?:trong|dang lap|dang dung|cong suat|tuong thich|ho tro|gan|lap|chay|theo bios|con trong|nang cap|ecc|bus|raid|thay|thuc te|tung khe|moi khe|co dung|co dung duoc|duoc khong|khac nhau)\b|\b\d+\s*(?:gb|tb|w|mt s|mhz)\b/.test(q);
  // Any extra clause or condition goes through evidence selection instead of the literal lookup.
  const extraClause = /[,;/?].+\S/.test(question.trim()) || /\b(?:va|hay|hoac|cong them|kem theo|bao gom|neu|voi|co phai)\b/.test(q);
  const directKeys = new Set(requested.map(([key]) => key));
  const direct = catalogEvidence(device, directKeys);
  if (!direct.length && directKeys.has('ports') && usable(device.specs?.ports)) {
    direct.push({ key: 'ports', label: 'Cổng kết nối', text: device.specs.ports, source: { label: 'Trang hãng đã tra cứu', url: safeUrl(device.officialUrl) } });
  }
  // A looked-up device already contains verified extracted specs; use those
  // literal facts directly for simple questions instead of requiring a second
  // AI evidence-selection pass.
  if (device.source === 'official-lookup' && direct.length === 1 && requested.length === 1 && !complex && !extraClause) {
    return formatResult(direct, device, { used: false });
  }
  if (!complex && !extraClause && [...directKeys].every((key) => ['ramType', 'ramSlots', 'ramMax', 'ramNote', 'ssdSlots', 'ssdMax', 'ssdNote', 'weight', 'ports', 'battery', 'display', 'cpu', 'gpu'].includes(key)) && requested.length === 1 && direct.length === 1 && topics.length <= 1) {
    return formatResult(direct, device, { used: false });
  }
  if (direct.length === 1 && requested.length === 1 && ['ramNote', 'ssdNote'].includes(requested[0][0])) {
    return formatResult(direct, device, { used: false });
  }

  const keys = new Set([...directKeys, ...topics.flatMap(([, , fields]) => fields)]);
  let evidence = [...catalogEvidence(device, keys), ...documentEvidence(question, documents, keywords)];
  // The catalogue is family-level; do not treat it as a compatibility or occupancy test.
  if (complex) {
    // Explicit upgrade notes are actionable facts for curated devices; keep
    // other family-level values out of compatibility answers.
    evidence = evidence.filter((item) => !item.key || item.key === 'ramNote' || item.key === 'ssdNote');
  }
  if (!evidence.length && device.source !== 'official-lookup' && !documents.length) {
    const code = [...(device.modelCodes || [])].sort((a, b) => b.length - a.length).find((model) => modelMentioned(question, model)) || device.modelCodes?.[0];
    if (code) {
      try {
        const found = await lookup(code, device.brand, { evidenceOnly: true });
        evidence = documentEvidence(question, found.qaDocuments, keywords);
      } catch { /* No verified documentation. */ }
    }
  }
  if (!evidence.length) return abstain();
  const answer = await select(question, device, evidence).catch(() => null);
  if (!answer?.ids?.length || answer.ids.some((id) => !Number.isInteger(id) || !evidence[id - 1])) return abstain();
  return formatResult(answer.ids.map((id) => evidence[id - 1]), device, answer.aiMeta);
}

module.exports = { answerUpgradeQuestion };
