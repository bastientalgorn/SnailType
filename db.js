// Shared IndexedDB setup
const DB_NAME = 'TypingTestDB';
const DB_VERSION = 4;
let db;

const DEFAULT_MODES = {
    "sprint": {
        name: "Sprint",
        options: {
            minWordLength: 3,
            maxWordLength: 20,
            numWords: 25,
            repetition: 1,
            minWpm: 0,
            allowError: true,
            onError: 'continue',
            maxTestRepeat: 1,
            wpmReduction: 0,
            useFrequency: true,
            useErrorRate: false,
            errorRateMethod: 'empirical',
            favorNewWords: false,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: true,
            mixedModeCount: 1,
            progressBar: 'none'
        }
    },
    "general": {
        name: "General",
        options: {
            minWordLength: 3,
            maxWordLength: 20,
            numWords: 50,
            repetition: 1,
            minWpm: 0,
            allowError: true,
            onError: 'continue',
            maxTestRepeat: 1,
            wpmReduction: 0,
            useFrequency: false,
            useErrorRate: false,
            errorRateMethod: 'empirical',
            favorNewWords: true,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: true,
            mixedModeCount: 2,
            progressBar: 'none'
        }
    },
    "targeted": {
        name: "Focus",
        options: {
            minWordLength: 3,
            maxWordLength: 20,
            numWords: 3,
            repetition: 3,
            minWpm: 60,
            allowError: false,
            onError: 'restart',
            maxTestRepeat: 10,
            wpmReduction: 5,
            useFrequency: false,
            useErrorRate: true,
            errorRateMethod: 'empirical',
            favorNewWords: false,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: true,
            mixedModeCount: 5,
            progressBar: 'none'
        }
    },
    "drill": {
        name: "Drill",
        options: {
            minWordLength: 3,
            maxWordLength: 20,
            numWords: 1,
            repetition: 10,
            minWpm: 80,
            allowError: false,
            onError: 'restart',
            maxTestRepeat: 10,
            wpmReduction: 5,
            useFrequency: false,
            useErrorRate: true,
            errorRateMethod: 'empirical',
            favorNewWords: false,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: true,
            mixedModeCount: 5,
            progressBar: 'none'
        }
    },
    "chords": {
        name: "Chords",
        options: {
            minWordLength: 3,
            maxWordLength: 5,
            numWords: 1,
            repetition: 1,
            minWpm: 200,
            allowError: false,
            onError: 'restart',
            maxTestRepeat: 10,
            wpmReduction: 5,
            useFrequency: false,
            useErrorRate: false,
            errorRateMethod: 'empirical',
            favorNewWords: false,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: false,
            mixedModeCount: 10,
            progressBar: 'none'
        }
    },
    "slow": {
        name: "Slow",
        options: {
            minWordLength: 3,
            maxWordLength: 20,
            numWords: 1,
            repetition: 1,
            minWpm: 40,
            allowError: false,
            onError: 'restart',
            maxTestRepeat: 100,
            wpmReduction: 0,
            useFrequency: false,
            useErrorRate: true,
            errorRateMethod: 'empirical',
            favorNewWords: false,
            capitalize: 'no',
            normalizeErrorByLength: false,
            recordStats: false,
            mixedModeCount: 1,
            progressBar: 'none'
        }
    },
    "mixed": {
        name: "Mixed"
    }
};

const DEFAULT_MIXED_TARGETED_COUNT = 5;

// Option field definitions (shared validation schema)
const OPTION_FIELDS = [
    { key: 'minWordLength', type: 'number', min: 1, max: 50 },
    { key: 'maxWordLength', type: 'number', min: 1, max: 50 },
    { key: 'numWords', type: 'number', min: 1, max: 1000 },
    { key: 'repetition', type: 'number', min: 1, max: 1000 },
    { key: 'minWpm', type: 'number', min: 0, max: 500 },
    { key: 'allowError', type: 'boolean' },
    { key: 'onError', type: 'enum', values: ['continue', 'restart', 'new-test'] },
    { key: 'maxTestRepeat', type: 'number', min: 1, max: 100 },
    { key: 'wpmReduction', type: 'number', min: 0, max: 1000 },
    { key: 'useFrequency', type: 'boolean' },
    { key: 'useErrorRate', type: 'boolean' },
    { key: 'errorRateMethod', type: 'enum', values: ['empirical', 'bayesian'] },
    { key: 'favorNewWords', type: 'boolean' },
    { key: 'capitalize', type: 'enum', values: ['no', 'yes', 'random'] },
    { key: 'normalizeErrorByLength', type: 'boolean' },
    { key: 'recordStats', type: 'boolean' },
    { key: 'mixedModeCount', type: 'number', min: 0, max: 100 },
    { key: 'progressBar', type: 'enum', values: ['none', 'cursor', 'dot', 'deathwall', 'blackwall'] }
];

// Reference default options (first mode's options as fallback for any field)
const REFERENCE_OPTIONS = DEFAULT_MODES["targeted"].options;

// Validate and sanitize a single options object. Always returns a valid object.
function sanitizeOptions(options) {
    if (!options || typeof options !== 'object') {
        return Object.assign({}, REFERENCE_OPTIONS);
    }

    const sanitized = {};
    for (const field of OPTION_FIELDS) {
        const val = options[field.key];
        const fallback = REFERENCE_OPTIONS[field.key];

        if (field.type === 'number') {
            const num = Number(val);
            if (!Number.isFinite(num) || !Number.isInteger(num)) {
                sanitized[field.key] = fallback;
            } else {
                sanitized[field.key] = Math.max(field.min, Math.min(field.max, num));
            }
        } else if (field.type === 'boolean') {
            if (typeof val === 'boolean') {
                sanitized[field.key] = val;
            } else if (val === 'true') {
                sanitized[field.key] = true;
            } else if (val === 'false') {
                sanitized[field.key] = false;
            } else {
                sanitized[field.key] = fallback;
            }
        } else if (field.type === 'enum') {
            if (field.values.includes(val)) {
                sanitized[field.key] = val;
            } else {
                sanitized[field.key] = fallback;
            }
        }
    }

    // Legacy migration: if onError is missing/invalid, infer it from allowError.
    // This preserves old behavior for modes saved before onError existed.
    const rawOnError = options.onError;
    const hasValidOnError = rawOnError === 'continue' || rawOnError === 'restart' || rawOnError === 'new-test';
    if (!hasValidOnError) {
        const rawAllowError = options.allowError;
        const allowError = rawAllowError === true || rawAllowError === 'true';
        sanitized.onError = allowError ? 'continue' : 'restart';
    }

    // Ensure min <= max word length
    if (sanitized.minWordLength > sanitized.maxWordLength) {
        sanitized.minWordLength = sanitized.maxWordLength;
    }

    // Clamp WPM reduction
    if (sanitized.maxTestRepeat > 1 && sanitized.wpmReduction > 0) {
        const maxAllowed = Math.floor(sanitized.minWpm / (sanitized.maxTestRepeat - 1));
        sanitized.wpmReduction = Math.min(sanitized.wpmReduction, maxAllowed);
    }

    return sanitized;
}

// Canonical key order — always enforced after sanitization
const MODE_ORDER = ['sprint', 'general', 'targeted', 'drill', 'chords', 'slow', 'mixed'];

// Validate and sanitize a full modes object. Always returns a valid modes dict.
function sanitizeModes(modes) {
    // Must be a non-null object with at least one key
    if (!modes || typeof modes !== 'object' || Array.isArray(modes)) {
        return JSON.parse(JSON.stringify(DEFAULT_MODES));
    }

    const sanitized = {};
    let count = 0;

    for (const [key, mode] of Object.entries(modes)) {
        if (count >= MODE_ORDER.length) break;
        if (!mode || typeof mode !== 'object') continue;

        const name = (typeof mode.name === 'string' && mode.name.trim() !== '')
            ? mode.name.trim()
            : key;

        sanitized[key] = {
            name: name,
            options: sanitizeOptions(mode.options)
        };
        count++;
    }

    // If nothing survived, return defaults
    if (count < 1) {
        return JSON.parse(JSON.stringify(DEFAULT_MODES));
    }

    // Enforce canonical key order
    const ordered = {};
    for (const key of MODE_ORDER) {
        if (sanitized[key]) ordered[key] = sanitized[key];
    }
    // Append any unknown keys after the canonical ones
    for (const key of Object.keys(sanitized)) {
        if (!ordered[key]) ordered[key] = sanitized[key];
    }

    return ordered;
}

// Initialize IndexedDB
async function initDB() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME, DB_VERSION);

        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            db = request.result;
            resolve(db);
        };

        request.onblocked = () => {
            console.warn('DB upgrade blocked — close other tabs using this app');
        };

        request.onupgradeneeded = (event) => {
            const database = event.target.result;

            if (!database.objectStoreNames.contains('wordStats')) {
                database.createObjectStore('wordStats', { keyPath: 'word' });
            }

            if (!database.objectStoreNames.contains('mistypedChars')) {
                database.createObjectStore('mistypedChars', { keyPath: 'id' });
            }

            if (!database.objectStoreNames.contains('settings')) {
                database.createObjectStore('settings', { keyPath: 'key' });
            }

            // errorSamples switched from keyPath:'id' (v3) to out-of-line
            // auto-increment keys (v4); drop and recreate so the old schema
            // doesn't linger. Any samples collected under v3 are lost, which
            // is fine since this is short-lived collected-for-analysis data.
            if (event.oldVersion < 4 && database.objectStoreNames.contains('errorSamples')) {
                database.deleteObjectStore('errorSamples');
            }
            if (!database.objectStoreNames.contains('errorSamples')) {
                database.createObjectStore('errorSamples', { autoIncrement: true });
            }
        };
    });
}

// Get a setting from IndexedDB
async function getSetting(key) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['settings'], 'readonly');
        const store = transaction.objectStore('settings');
        const request = store.get(key);
        request.onsuccess = () => resolve(request.result ? request.result.value : null);
        request.onerror = () => reject(request.error);
    });
}

// Save a setting to IndexedDB
async function saveSetting(key, value) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['settings'], 'readwrite');
        const store = transaction.objectStore('settings');
        const request = store.put({ key, value });
        request.onsuccess = () => resolve();
        request.onerror = () => reject(request.error);
    });
}

// Load modes from IndexedDB — always returns a valid, sanitized modes object
async function loadModes() {
    try {
        const saved = await getSetting('modes');
        if (saved) {
            // Merge saved modes with defaults to ensure new modes are always available
            const merged = { ...DEFAULT_MODES };
            for (const [key, mode] of Object.entries(saved)) {
                if (merged[key]) {
                    // Update existing mode's options while keeping default structure
                    merged[key] = {
                        name: mode.name || merged[key].name,
                        options: sanitizeOptions(mode.options)
                    };
                }
            }
            return merged;
        }
    } catch (e) {
        console.error('Failed to load modes from DB:', e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_MODES));
}

// Save modes to IndexedDB — sanitizes before saving
async function saveModes(modes) {
    const sanitized = sanitizeModes(modes);
    await saveSetting('modes', sanitized);
}

// Load active mode key — always returns a valid key
async function loadActiveMode() {
    const modes = await loadModes();
    try {
        const key = await getSetting('activeMode');
        if (typeof key === 'string' && modes[key]) return key;
    } catch (e) {
        console.error('Failed to load active mode from DB:', e);
    }
    return Object.keys(modes)[0];
}

// Save active mode key
async function saveActiveMode(key) {
    await saveSetting('activeMode', key);
}

// Load mixed targeted count
async function loadMixedTargetedCount() {
    try {
        const count = await getSetting('mixedTargetedCount');
        if (typeof count === 'number' && count >= 1 && count <= 100) {
            return count;
        }
    } catch (e) {
        console.error('Failed to load mixedTargetedCount:', e);
    }
    return DEFAULT_MIXED_TARGETED_COUNT;
}

// Save mixed targeted count
async function saveMixedTargetedCount(count) {
    const sanitized = Math.max(1, Math.min(100, Math.floor(count)));
    await saveSetting('mixedTargetedCount', sanitized);
}

// Load mixed mode progress (which segment and how many tests done in it)
async function loadMixedProgress() {
    try {
        const progress = await getSetting('mixedProgress');
        if (progress && typeof progress === 'object') {
            const segmentIndex = Number(progress.segmentIndex);
            const testsDoneInSegment = Number(progress.testsDoneInSegment);
            return {
                segmentIndex: Number.isInteger(segmentIndex) && segmentIndex >= 0 ? segmentIndex : 0,
                testsDoneInSegment: Number.isInteger(testsDoneInSegment) && testsDoneInSegment >= 0 ? testsDoneInSegment : 0
            };
        }
    } catch (e) {
        console.error('Failed to load mixedProgress:', e);
    }
    return { segmentIndex: 0, testsDoneInSegment: 0 };
}

// Save mixed mode progress
async function saveMixedProgress(segmentIndex, testsDoneInSegment) {
    await saveSetting('mixedProgress', {
        segmentIndex: Math.max(0, Math.floor(segmentIndex) || 0),
        testsDoneInSegment: Math.max(0, Math.floor(testsDoneInSegment) || 0)
    });
}

// --- Sprint history ---------------------------------------------------------
// One entry per completed Sprint test: { wpm, accuracy } where accuracy is the
// share of keystrokes typed correctly, in 0..1. Kept in the settings store so
// no schema change is needed, and capped so the record can't grow without end.
const SPRINT_RUNS_MAX = 500;

async function loadSprintRuns() {
    try {
        const runs = await getSetting('sprintRuns');
        if (!Array.isArray(runs)) return [];
        return runs
            .map(r => ({ wpm: Number(r?.wpm), accuracy: Number(r?.accuracy) }))
            .filter(r => Number.isFinite(r.wpm) && Number.isFinite(r.accuracy));
    } catch (e) {
        console.error('Failed to load sprintRuns:', e);
        return [];
    }
}

// Append one run, dropping the oldest once the cap is reached
async function addSprintRun(wpm, accuracy) {
    const runs = await loadSprintRuns();
    runs.push({ wpm, accuracy });
    await saveSetting('sprintRuns', runs.slice(-SPRINT_RUNS_MAX));
}

async function clearSprintRuns() {
    await saveSetting('sprintRuns', []);
}

// --- Keystroke pair delays ---------------------------------------------------
// Histogram of the delay between every two consecutive keystrokes, keyed by
// the exact two-character pair typed (case-sensitive, e.g. "ab", "aB", " a").
// Pairs involving a non-printable keystroke (backspace, arrows, ...) are never
// recorded — see app.js, which breaks the chain whenever that happens.
//
// Delays are bucketed rather than stored individually, to keep the record a
// small, fixed-size table instead of an ever-growing log:
//   bin 0..15: [0-25), [25-50), ..., [375-400) ms
//   bin 16:    400ms and above
const CHAR_PAIR_BIN_SIZE = 25;
const CHAR_PAIR_BIN_COUNT = 17;

function delayToBinIndex(ms) {
    return Math.min(Math.floor(Math.max(ms, 0) / CHAR_PAIR_BIN_SIZE), CHAR_PAIR_BIN_COUNT - 1);
}

async function loadCharPairDelays() {
    try {
        const stored = await getSetting('charPairDelays');
        return (stored && typeof stored === 'object') ? stored : {};
    } catch (e) {
        console.error('Failed to load charPairDelays:', e);
        return {};
    }
}

// Merge one test's locally-accumulated pair counts into the stored totals.
// `counts` is { pair: [bin0, bin1, ...] }, same shape as the stored record.
// N is the target sample size per key: once a key's histogram overflows it,
// old bins are decayed by (N-1)/N so recent data carries more weight and
// the histogram doesn't grow without bound. Only keys touched by this test
// are decayed - a pair/word you haven't typed in a while keeps its old data.
const CHAR_PAIR_DECAY_N = 1000;
const WORD_DELAY_DECAY_N = 100;

async function mergeCharPairDelays(counts) {
    if (!counts || Object.keys(counts).length === 0) return;

    const stored = await loadCharPairDelays();
    mergeBinCounts(stored, counts, CHAR_PAIR_DECAY_N);
    await saveSetting('charPairDelays', stored);
}

async function clearCharPairDelays() {
    await saveSetting('charPairDelays', {});
}

// Add `counts` (key -> bins) into `stored` (key -> bins) in place, then
// decay keys whose total exceeds N so old data gradually loses weight.
function mergeBinCounts(stored, counts, N) {
    for (const [key, bins] of Object.entries(counts)) {
        const existing = stored[key] || new Array(CHAR_PAIR_BIN_COUNT).fill(0);
        for (let i = 0; i < CHAR_PAIR_BIN_COUNT; i++) existing[i] += bins[i] || 0;

        let sum = 0;
        for (let i = 0; i < CHAR_PAIR_BIN_COUNT; i++) sum += existing[i];
        if (sum > N) {
            const factor = (N - 1) / N;
            for (let i = 0; i < CHAR_PAIR_BIN_COUNT; i++) existing[i] *= factor;
        }

        stored[key] = existing;
    }
}

// --- Per-word keystroke interval -------------------------------------------
// Average delay between keystrokes within a single occurrence of a word:
// (time of its last letter - time of its first letter) / (word.length - 1).
// Keyed by the word exactly as typed (case-sensitive, so "Hello" and "hello"
// are tracked separately). Uses the same 25ms bins as the pair delays, but is
// kept as its own record since it measures a different thing (overall pace
// across a whole word, not a single keystroke-to-keystroke gap).
async function loadWordDelays() {
    try {
        const stored = await getSetting('wordDelays');
        return (stored && typeof stored === 'object') ? stored : {};
    } catch (e) {
        console.error('Failed to load wordDelays:', e);
        return {};
    }
}

async function mergeWordDelays(counts) {
    if (!counts || Object.keys(counts).length === 0) return;

    const stored = await loadWordDelays();
    mergeBinCounts(stored, counts, WORD_DELAY_DECAY_N);
    await saveSetting('wordDelays', stored);
}

async function clearWordDelays() {
    await saveSetting('wordDelays', {});
}

// --- Keymap -----------------------------------------------------------------
// A 3x10 grid describing the physical layout of the letter keys.
// Row 0 = top row, row 1 = home row, row 2 = bottom row.
// Columns 0-4 are the left hand, columns 5-9 the right hand.
const KEYMAP_ROWS = 3;
const KEYMAP_COLS = 10;

const DEFAULT_KEYMAP = [
    ['q', 'w', 'e', 'r', 't', 'y', 'u', 'i', 'o', 'p'],
    ['a', 's', 'd', 'f', 'g', 'h', 'j', 'k', 'l', ';'],
    ['z', 'x', 'c', 'v', 'b', 'n', 'm', ',', '.', '/']
];

// Ensure a keymap is always a 3x10 grid of single characters.
// Empty cells are allowed and preserved; only missing cells fall back to QWERTY.
function sanitizeKeymap(keymap) {
    const result = [];
    for (let r = 0; r < KEYMAP_ROWS; r++) {
        const row = [];
        for (let c = 0; c < KEYMAP_COLS; c++) {
            const raw = Array.isArray(keymap) && Array.isArray(keymap[r]) ? keymap[r][c] : undefined;
            if (typeof raw === 'string') {
                // A deliberate blank stays blank
                const value = raw.trim();
                row.push(value ? value.slice(0, 1).toLowerCase() : '');
            } else {
                row.push(DEFAULT_KEYMAP[r][c]);
            }
        }
        result.push(row);
    }
    return result;
}

// Check a keymap contains every letter of the alphabet at least once.
// Duplicates are allowed. Returns the sorted list of missing letters.
function findMissingLetters(keymap) {
    const present = new Set();
    for (const row of sanitizeKeymap(keymap)) {
        for (const char of row) {
            if (char) present.add(char);
        }
    }
    const missing = [];
    for (let i = 0; i < 26; i++) {
        const letter = String.fromCharCode(97 + i);
        if (!present.has(letter)) missing.push(letter);
    }
    return missing;
}

// Load keymap — always returns a valid 3x10 grid
async function loadKeymap() {
    try {
        const saved = await getSetting('keymap');
        if (saved) return sanitizeKeymap(saved);
    } catch (e) {
        console.error('Failed to load keymap from DB:', e);
    }
    return JSON.parse(JSON.stringify(DEFAULT_KEYMAP));
}

// Save keymap — sanitizes before saving.
// Rejects a keymap that is missing letters so the layout always covers a-z.
async function saveKeymap(keymap) {
    const missing = findMissingLetters(keymap);
    if (missing.length > 0) {
        const error = new Error(`Keymap is missing: ${missing.join(', ')}`);
        error.missingLetters = missing;
        throw error;
    }
    await saveSetting('keymap', sanitizeKeymap(keymap));
}

// --- Error rate estimation ---------------------------------------------------
// Two ways to estimate how often a word is mistyped:
//   - 'empirical': raw failures / attempts (0 when never attempted)
//   - 'bayesian' : shrunk toward a shared prior fitted across every word's
//                  stats, following the Beta-Binomial empirical Bayes method
//                  described in beta_binomial_empirical_bayes.md
//
// computeBetaPrior() fits the shared prior {mu, theta} once from a list of
// {successes, failures} records (one per word). getFailRate() then applies
// either method to a single word's stats using that prior.

// Fit a shared Beta(alpha, beta) prior over word fail-rates using the
// method-of-moments empirical Bayes estimator (see the .md for the derivation).
function computeBetaPrior(statsList) {
    const entries = (statsList || []).filter(s => (s.successes + s.failures) > 0);
    const m = entries.length;

    if (m === 0) {
        // No data anywhere: nothing to shrink toward.
        return { mu: 0, theta: 0 };
    }

    let sumK = 0;
    let sumN = 0;
    for (const e of entries) {
        sumK += e.failures;
        sumN += e.successes + e.failures;
    }
    const mu = sumN > 0 ? sumK / sumN : 0;

    if (m === 1) {
        // Can't estimate between-word variance from a single word.
        return { mu, theta: 0 };
    }

    const phats = entries.map(e => e.failures / (e.successes + e.failures));
    const pbar = phats.reduce((a, b) => a + b, 0) / m;
    const s2 = phats.reduce((acc, p) => acc + (p - pbar) ** 2, 0) / (m - 1);

    const avgInvN = entries.reduce((acc, e) => acc + 1 / (e.successes + e.failures), 0) / m;
    let varP = s2 - mu * (1 - mu) * avgInvN;

    // With small per-word sample sizes, the sampling-noise correction often
    // overshoots and pushes the estimate below zero. Treating that as "zero
    // between-word variance" would make theta infinite, collapsing every
    // word's estimate to the exact same global mean. Instead fall back to
    // the uncorrected (raw) variance, which still lets words with very
    // different empirical rates pull apart from each other.
    if (!(varP > 0)) varP = s2;

    let theta;
    if (!(varP > 0) || mu <= 0 || mu >= 1) {
        // Still no measurable spread between words: everyone really does
        // seem to share one true rate.
        theta = Infinity;
    } else {
        theta = mu * (1 - mu) / varP - 1;
        if (!Number.isFinite(theta) || theta < 0) theta = Infinity;
    }

    return { mu, theta };
}

// Posterior expected fail rate for one word, given a prior fitted by
// computeBetaPrior().
function bayesianFailRate(stats, prior) {
    const n = stats.successes + stats.failures;
    const { mu, theta } = prior || { mu: 0, theta: 0 };

    if (!Number.isFinite(theta)) return mu;
    if (theta + n === 0) return mu;
    return (theta * mu + stats.failures) / (theta + n);
}

// Single entry point used everywhere a word's fail rate is needed, so the
// practice-selection logic and the stats page always agree on the number.
//   - method: 'empirical' or 'bayesian'
//   - prior: required for 'bayesian' (see computeBetaPrior())
function getFailRate(stats, method, prior) {
    if (method === 'bayesian' && prior) {
        return bayesianFailRate(stats, prior);
    }
    const n = stats.successes + stats.failures;
    return n > 0 ? stats.failures / n : 0;
}

// --- Error samples ------------------------------------------------------
// Raw keystroke capture around typing errors (only recorded when the
// "On Error" mode option is 'restart' or 'new-test'), used for later offline
// analysis of mistake patterns (swapped letters, near-simultaneous presses,
// etc.). Each sample is { word, keys, t }, where `keys`/`t` are parallel
// arrays (key name and ms offset from the first keystroke) covering the raw
// key log (see formatKeyForLog in app.js) starting at the space before the
// mistyped word (or the very first character, if it's the first word of the
// test), through the error itself and up to 300ms afterward.
const ERROR_SAMPLES_MAX = 10000;

// Append one error sample, dropping the oldest once the store exceeds
// ERROR_SAMPLES_MAX (FIFO cap).
async function addErrorSample(sample) {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['errorSamples'], 'readwrite');
        const store = transaction.objectStore('errorSamples');

        store.add(sample);

        // Trim oldest entries once over the cap. Keys are auto-incrementing,
        // so the lowest keys are the oldest samples.
        const countReq = store.count();
        countReq.onsuccess = () => {
            const excess = countReq.result - ERROR_SAMPLES_MAX;
            if (excess > 0) {
                const cursorReq = store.openCursor();
                let deleted = 0;
                cursorReq.onsuccess = (event) => {
                    const cursor = event.target.result;
                    if (cursor && deleted < excess) {
                        cursor.delete();
                        deleted++;
                        cursor.continue();
                    }
                };
            }
        };

        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(transaction.error);
    });
}

// Return every stored error sample (used by the stats page's download button).
async function getErrorSamples() {
    return new Promise((resolve, reject) => {
        const transaction = db.transaction(['errorSamples'], 'readonly');
        const store = transaction.objectStore('errorSamples');
        const request = store.getAll();

        request.onsuccess = () => resolve(request.result || []);
        request.onerror = () => reject(request.error);
    });
}

export { initDB, db, getSetting, saveSetting, loadModes, saveModes, loadActiveMode, saveActiveMode, loadMixedTargetedCount, saveMixedTargetedCount, loadMixedProgress, saveMixedProgress, loadSprintRuns, addSprintRun, clearSprintRuns, CHAR_PAIR_BIN_SIZE, CHAR_PAIR_BIN_COUNT, delayToBinIndex, loadCharPairDelays, mergeCharPairDelays, clearCharPairDelays, loadWordDelays, mergeWordDelays, clearWordDelays, loadKeymap, saveKeymap, sanitizeKeymap, findMissingLetters, sanitizeOptions, sanitizeModes, computeBetaPrior, bayesianFailRate, getFailRate, addErrorSample, getErrorSamples, DEFAULT_MODES, DEFAULT_MIXED_TARGETED_COUNT, DEFAULT_KEYMAP, KEYMAP_ROWS, KEYMAP_COLS, OPTION_FIELDS };
