import { initDB, loadModes, saveModes, loadKeymap, saveKeymap, findMissingLetters, DEFAULT_MODES, DEFAULT_KEYMAP, KEYMAP_ROWS, KEYMAP_COLS, OPTION_FIELDS, sanitizeOptions } from './db.js';

// UI labels and descriptions for option fields (extends the schema from db.js)
const OPTION_UI = {
    minWordLength: { label: 'Min Word Length', desc: 'Minimum word length to practice' },
    maxWordLength: { label: 'Max Word Length', desc: 'Maximum word length to practice' },
    numWords: { label: 'Number of Words', desc: 'Number of unique words per test' },
    repetition: { label: 'Repetitions', desc: 'How many times each word appears (N/A for Slow)' },
    minWpm: { label: 'Target WPM', desc: 'Target typing speed (for Slow: speed to reach before exiting)' },
    allowError: { label: 'Allow Errors', desc: 'Allow mistakes and still pass (N/A for Slow)', choices: [{ value: 'false', text: 'No' }, { value: 'true', text: 'Yes' }] },
    onError: { label: 'On Error', desc: 'Behavior when an error is made: continue, restart same test, or start a new test', choices: [{ value: 'continue', text: 'Continue' }, { value: 'restart', text: 'Restart' }, { value: 'new-test', text: 'New test' }] },
    maxTestRepeat: { label: 'Max Repeats', desc: 'Max retry attempts (for Slow: max word repetitions before exiting)' },
    wpmReduction: { label: 'WPM Reduction', desc: 'WPM reduction per retry (N/A for Slow)' },
    useFrequency: { label: 'Use Word Frequency', desc: 'Prioritize common words based on frequency data', choices: [{ value: 'true', text: 'Yes' }, { value: 'false', text: 'No' }] },
    useErrorRate: { label: 'Use Error Rate', desc: 'Focus on words with higher error rates', choices: [{ value: 'true', text: 'Yes' }, { value: 'false', text: 'No' }] },
    errorRateMethod: { label: 'Error Rate Method', desc: 'How word fail rate is estimated: raw empirical ratio, or Bayesian shrinkage toward the global average', choices: [{ value: 'empirical', text: 'Empirical' }, { value: 'bayesian', text: 'Bayesian' }] },
    favorNewWords: { label: 'Favor New Words', desc: 'Prioritize words you haven\'t practiced yet', choices: [{ value: 'true', text: 'Yes' }, { value: 'false', text: 'No' }] },
    capitalize: { label: 'Capitalize', desc: 'Word capitalization', choices: [{ value: 'no', text: 'No' }, { value: 'yes', text: 'Yes' }, { value: 'random', text: 'Random' }] },
    normalizeErrorByLength: { label: 'Normalize Error by Length', desc: 'Divide error rate by word length', choices: [{ value: 'true', text: 'Yes' }, { value: 'false', text: 'No' }] },
    recordStats: { label: 'Record Stats', desc: 'Save this mode\'s results to your statistics. Turn off for pure practice modes.', choices: [{ value: 'true', text: 'Yes' }, { value: 'false', text: 'No' }] },
    mixedModeCount: { label: 'Tests in Mixed Mode', desc: 'Number of tests of this mode when in Mixed super-mode (0 to skip)' },
    progressBar: { label: 'Progress Bar', desc: 'Show a marker of where you should be typing to reach the target WPM (N/A for Slow)', choices: [{ value: 'none', text: 'None' }, { value: 'cursor', text: 'Cursor' }, { value: 'dot', text: 'Dot' }, { value: 'deathwall', text: 'Death wall' }, { value: 'blackwall', text: 'Black wall' }] }
};

// Build the modes table
async function buildTable() {
    const container = document.getElementById('modes-table-container');
    const modes = await loadModes();
    // One column per mode (exclude Mixed, which has no options of its own)
    const modeKeys = Object.keys(modes).filter(k => k !== 'mixed');

    const table = document.createElement('table');
    table.classList.add('modes-table');

    // Header row: empty cell + one column per mode
    const thead = document.createElement('thead');
    const headerRow = document.createElement('tr');
    const emptyTh = document.createElement('th');
    emptyTh.textContent = 'Option';
    headerRow.appendChild(emptyTh);
    for (const key of modeKeys) {
        const th = document.createElement('th');
        th.textContent = modes[key].name;
        headerRow.appendChild(th);
    }
    thead.appendChild(headerRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');

    // Option rows
    for (const field of OPTION_FIELDS) {
        // Legacy field kept in storage for backward compatibility only.
        if (field.key === 'allowError') continue;

        const ui = OPTION_UI[field.key] || { label: field.key };
        const row = document.createElement('tr');
        const labelTd = document.createElement('td');
        labelTd.classList.add('option-label-cell');
        const labelSpan = document.createElement('span');
        labelSpan.textContent = ui.label;
        labelTd.appendChild(labelSpan);
        if (ui.desc) {
            const descSpan = document.createElement('span');
            descSpan.classList.add('option-desc');
            descSpan.textContent = ui.desc;
            labelTd.appendChild(descSpan);
        }
        row.appendChild(labelTd);

        for (const key of modeKeys) {
            const td = document.createElement('td');
            const val = modes[key].options[field.key];

            // Skip mixedTargetedCount for non-mixed modes (won't appear in main table)
            if (field.key === 'mixedTargetedCount') {
                continue;
            }

            // Slow mode: mark certain fields as N/A
            if (key === 'slow' && ['repetition', 'wpmReduction', 'progressBar'].includes(field.key)) {
                td.textContent = 'N/A';
                td.style.color = '#666';
                td.style.textAlign = 'center';
                row.appendChild(td);
                continue;
            }
            if (field.type === 'number') {
                const input = document.createElement('input');
                input.type = 'number';
                input.min = field.min;
                input.max = field.max;
                input.value = val;
                input.dataset.modeKey = key;
                input.dataset.field = field.key;
                input.classList.add('mode-input');
                td.appendChild(input);
            } else if (field.type === 'boolean' || field.type === 'enum') {
                const select = document.createElement('select');
                select.dataset.modeKey = key;
                select.dataset.field = field.key;
                select.classList.add('mode-input');
                const choices = ui.choices || (field.type === 'boolean'
                    ? [{ value: 'false', text: 'No' }, { value: 'true', text: 'Yes' }]
                    : field.values.map(v => ({ value: v, text: v })));
                for (const choice of choices) {
                    const opt = document.createElement('option');
                    opt.value = choice.value;
                    opt.textContent = choice.text;
                    if (String(val) === choice.value) opt.selected = true;
                    select.appendChild(opt);
                }
                td.appendChild(select);
            }
            row.appendChild(td);
        }
        tbody.appendChild(row);
    }

    table.appendChild(tbody);
    container.innerHTML = '';
    container.appendChild(table);

    // Autosave: a number input commits on blur/Enter, a select on selection
    for (const input of table.querySelectorAll('.mode-input')) {
        input.addEventListener('change', saveOptions);
    }
}

// Persist the modes table. Called on every change, so it must be cheap and
// must not rebuild the table (that would steal focus while editing).
async function saveOptions() {
    try {
        const modes = await readTableValues();
        await saveModes(modes);  // saveModes sanitizes before saving
        showToast('Saved');
    } catch (e) {
        console.error('Failed to save options:', e);
        showToast('Could not save options');
    }
}

// Persist the keymap, unless it is missing letters
async function saveKeymapIfValid() {
    if (!validateKeymap()) return;
    try {
        await saveKeymap(readKeymapValues());
        showToast('Saved');
    } catch (e) {
        console.error('Failed to save keymap:', e);
        showToast('Could not save keyboard layout');
    }
}

// Read all values from the table and return modes object
async function readTableValues() {
    const modes = await loadModes();
    const modeKeys = Object.keys(modes);
    const inputs = document.querySelectorAll('.mode-input');

    for (const input of inputs) {
        const key = input.dataset.modeKey;
        const field = input.dataset.field;
        if (field === '_NAME_') {
            modes[key].name = input.value.trim() || modes[key].name;
        } else {
            const fieldDef = OPTION_FIELDS.find(f => f.key === field);
            if (fieldDef && fieldDef.type === 'number') {
                modes[key].options[field] = input.value;
            } else if (fieldDef) {
                // boolean or enum
                let v = input.value;
                if (v === 'true') v = true;
                else if (v === 'false') v = false;
                modes[key].options[field] = v;
            }
        }
    }

    return modes;
}

// Keymap display shape. Purely cosmetic: it only changes how the grid is drawn
// on this page, never the stored layout or anything the app computes from it.
const KEYMAP_SHAPE_STORAGE_KEY = 'keymapShape';

function getKeymapShape() {
    return localStorage.getItem(KEYMAP_SHAPE_STORAGE_KEY) === 'staggered'
        ? 'staggered'
        : 'ortholinear';
}

function applyKeymapShape(shape) {
    const grid = document.getElementById('keymap-grid');
    if (grid) grid.classList.toggle('keymap-staggered', shape === 'staggered');

    const btn = document.getElementById('keymap-shape-btn');
    // The button shows what it will switch to, not the current state
    if (btn) btn.textContent = shape === 'staggered' ? 'Ortholinear' : 'Staggered';
}

// Build the 3x10 keymap grid
async function buildKeymap() {
    const container = document.getElementById('keymap-grid');
    if (!container) return;
    const keymap = await loadKeymap();

    // Move focus to the Nth key in the grid (flat index, so it wraps across rows)
    const focusKey = (index) => {
        const keys = container.querySelectorAll('.keymap-key');
        if (index >= 0 && index < keys.length) {
            keys[index].focus();
            keys[index].select();
            return true;
        }
        return false;
    };

    container.innerHTML = '';
    for (let r = 0; r < KEYMAP_ROWS; r++) {
        const rowDiv = document.createElement('div');
        rowDiv.classList.add('keymap-row');
        for (let c = 0; c < KEYMAP_COLS; c++) {
            const flatIndex = r * KEYMAP_COLS + c;
            const input = document.createElement('input');
            input.type = 'text';
            input.maxLength = 1;
            input.value = keymap[r][c];
            input.dataset.row = r;
            input.dataset.col = c;
            input.classList.add('keymap-key');
            if (!input.value) input.classList.add('keymap-empty');
            // Visually separate the left and right hands
            if (c === 5) input.classList.add('keymap-gap');

            const markEmpty = () => input.classList.toggle('keymap-empty', input.value === '');

            // Typing a character advances to the next key, wrapping to the next row
            input.addEventListener('input', () => {
                input.value = input.value.trim().slice(0, 1).toLowerCase();
                markEmpty();
                validateKeymap();
                saveKeymapIfValid();
                if (input.value) focusKey(flatIndex + 1);
            });

            input.addEventListener('keydown', (e) => {
                if (e.key === ' ' || e.key === 'Delete') {
                    // Blank this key out and move on
                    e.preventDefault();
                    input.value = '';
                    markEmpty();
                    validateKeymap();
                    saveKeymapIfValid();
                    focusKey(flatIndex + 1);
                } else if (e.key === 'Backspace' && input.value === '') {
                    // Already empty: step back to the previous key
                    e.preventDefault();
                    focusKey(flatIndex - 1);
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    focusKey(flatIndex + 1);
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    focusKey(flatIndex - 1);
                } else if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    focusKey(flatIndex + KEYMAP_COLS);
                } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    focusKey(flatIndex - KEYMAP_COLS);
                }
            });

            input.addEventListener('focus', () => input.select());
            rowDiv.appendChild(input);
        }
        container.appendChild(rowDiv);
    }
    applyKeymapShape(getKeymapShape());
    validateKeymap();
}

// Show which letters are missing from the grid. Returns true when valid.
function validateKeymap() {
    const warning = document.getElementById('keymap-warning');
    const missing = findMissingLetters(readKeymapValues());
    if (warning) {
        warning.textContent = missing.length
            ? `Missing letter${missing.length > 1 ? 's' : ''}: ${missing.join(' ')}`
            : '';
        warning.classList.toggle('visible', missing.length > 0);
    }
    return missing.length === 0;
}

// Read the keymap grid into a 3x10 array
function readKeymapValues() {
    const keymap = [];
    for (let r = 0; r < KEYMAP_ROWS; r++) {
        keymap.push(new Array(KEYMAP_COLS).fill(''));
    }
    for (const input of document.querySelectorAll('.keymap-key')) {
        const r = Number(input.dataset.row);
        const c = Number(input.dataset.col);
        if (keymap[r]) keymap[r][c] = input.value;
    }
    return keymap;
}

// Show toast notification
function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('visible');
    setTimeout(() => {
        toast.classList.remove('visible');
    }, 2000);
}

// Initialize page
async function init() {
    try {
        await initDB();
        await buildTable();
        await buildKeymap();
    } catch (e) {
        console.error('Options init error:', e);
    }

    document.getElementById('reset-options-btn').addEventListener('click', async () => {
        const ok = window.confirm(
            'Reset all mode options to their default values?\n\n' +
            'The keyboard layout and your typing statistics are not affected.'
        );
        if (!ok) return;

        await saveModes(JSON.parse(JSON.stringify(DEFAULT_MODES)));
        await buildTable();
        showToast('Options reset to default');
    });

    document.getElementById('keymap-shape-btn').addEventListener('click', () => {
        const next = getKeymapShape() === 'staggered' ? 'ortholinear' : 'staggered';
        localStorage.setItem(KEYMAP_SHAPE_STORAGE_KEY, next);
        applyKeymapShape(next);
    });

    document.getElementById('reset-keymap-btn').addEventListener('click', async () => {
        const ok = window.confirm(
            'Reset the keyboard layout to QWERTY?\n\n' +
            'Your mode options and typing statistics are not affected.'
        );
        if (!ok) return;

        await saveKeymap(JSON.parse(JSON.stringify(DEFAULT_KEYMAP)));
        await buildKeymap();
        showToast('Keymap reset to default');
    });
}

init();
