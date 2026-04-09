// DOM Elements
const views = document.querySelectorAll('.view');
const navNewExp = document.getElementById('nav-new-exp');
const navPastExp = document.getElementById('nav-past-exp');
const btnStartLanding = document.getElementById('btn-start-landing');

// Form Elements
const experimentForm = document.getElementById('experiment-form');
const variablesList = document.getElementById('variables-list');
const btnAddVar = document.getElementById('btn-add-var');

// Simulation Elements
const simProgress = document.getElementById('sim-progress');
const simStatusText = document.getElementById('sim-statusText');
const simLogs = document.getElementById('sim-logs');

// Results Elements
const resExpName = document.getElementById('res-exp-name');
const bestScoreEl = document.getElementById('best-score');
const bestCostEl = document.getElementById('best-cost');
const bestVarsContainer = document.getElementById('best-vars-container');
const insightsList = document.getElementById('insights-list');
const tableHeadRow = document.getElementById('table-head-row');
const tableBody = document.getElementById('table-body');
const whatifControls = document.getElementById('whatif-controls');
const whatifPrediction = document.getElementById('whatif-prediction');

// Global State
let currentExperiment = null;
let charts = {};

// Navigation
function switchView(viewId) {
    views.forEach(view => {
        if(view.id === viewId) {
            view.classList.remove('hidden');
            view.classList.add('active');
        } else {
            view.classList.add('hidden');
            view.classList.remove('active');
        }
    });
}

btnStartLanding.addEventListener('click', () => switchView('experiment-creation'));
navNewExp.addEventListener('click', () => switchView('experiment-creation'));
navPastExp.addEventListener('click', () => {
    loadHistory();
    switchView('past-experiments');
});
document.getElementById('btn-new').addEventListener('click', () => {
    experimentForm.reset();
    switchView('experiment-creation');
});
document.getElementById('btn-rerun').addEventListener('click', () => runSimulationFlow(currentExperiment.config));

// Dynamic Variables Form
btnAddVar.addEventListener('click', () => {
    const varItem = document.createElement('div');
    varItem.className = 'variable-item glass-card-inner';
    varItem.innerHTML = `
        <div class="var-inputs">
            <input type="text" class="var-name" placeholder="Variable Name" required>
            <input type="text" class="var-values" placeholder="Values (comma-separated)" required>
        </div>
    `;
    variablesList.appendChild(varItem);
});

// Form Submission
experimentForm.addEventListener('submit', (e) => {
    e.preventDefault();
    
    const name = document.getElementById('exp-name').value;
    const goal = document.getElementById('exp-goal').value;
    
    const varElements = document.querySelectorAll('.variable-item');
    const variables = [];
    
    varElements.forEach(el => {
        const varName = el.querySelector('.var-name').value.trim();
        const varValuesStr = el.querySelector('.var-values').value;
        const values = varValuesStr.split(',').map(v => v.trim()).filter(v => v !== '');
        
        if(varName && values.length > 0) {
            variables.push({ name: varName, values: values });
        }
    });
    
    if(variables.length === 0) {
        alert('Please add at least one valid variable.');
        return;
    }
    
    const config = { name, goal, variables };
    runSimulationFlow(config);
});

// Logic: Generate Combinations (Cartesian Product)
function generateCombinations(variables) {
    const result = [];
    const maxIndex = variables.length - 1;
    function helper(arr, i) {
        for (let j = 0, l = variables[i].values.length; j < l; j++) {
            let a = arr.slice(0); // clone arr
            a.push({ name: variables[i].name, value: variables[i].values[j] });
            if (i === maxIndex) {
                result.push(a);
            } else {
                helper(a, i + 1);
            }
        }
    }
    helper([], 0);
    return result;
}

// Logic: Scoring Engine
// Deterministic but with slight randomness so re-runs look cool
function calculateScore(combo, goal, addRandomness = false) {
    let baseScore = goal === 'maximize' ? 40 : 100;
    
    // Create deterministic influences based on string hashing or numeric values
    let influence = 0;
    let cost = 1.0;
    
    combo.forEach(v => {
        let val = parseFloat(v.value);
        if(isNaN(val)) {
            // String hash
            val = v.value.length * 2.5;
        }
        
        // Pseudo-logic: some variables increase, some decrease. 
        // We use character codes of the var name to determine direction
        let dir = v.name.charCodeAt(0) % 2 === 0 ? 1 : -1;
        influence += (val * dir) % 30; // dampening
        cost += Math.abs(val) * 0.1;
    });
    
    let finalScore = baseScore + influence;
    if(finalScore < 0) finalScore = Math.abs(finalScore);
    if(finalScore > 100 && goal === 'maximize') finalScore = 100 - (finalScore % 10);
    
    let randomJitter = addRandomness ? (Math.random() * 6 - 3) : 0; // -3 to +3
    finalScore += randomJitter;
    
    // Ensure bounds
    if(finalScore < 1) finalScore = 1.5;
    if(goal === 'maximize' && finalScore > 99.9) finalScore = 99.9;
    
    return {
        score: parseFloat(finalScore.toFixed(2)),
        cost: parseFloat(cost.toFixed(2)),
        timeMs: Math.floor(cost * 15)
    };
}

// Simulation Flow
async function runSimulationFlow(config) {
    switchView('simulation-view');
    simProgress.style.width = '0%';
    simLogs.innerHTML = '';
    simStatusText.textContent = 'Generating combinatorial space...';
    
    const combos = generateCombinations(config.variables);
    
    // Cap at 1000 combinations for browser safety
    const maxCombos = Math.min(combos.length, 1000); 
    const results = [];
    
    // Simulate delay and batch processing
    await new Promise(r => setTimeout(r, 800));
    simStatusText.textContent = `Running ${maxCombos} iterations...`;
    
    const batchSize = Math.ceil(maxCombos / 10);
    
    for(let i = 0; i < maxCombos; i++) {
        const combo = combos[i];
        const metrics = calculateScore(combo, config.goal, true); // true for randomness
        
        results.push({
            id: i,
            combination: combo,
            score: metrics.score,
            cost: metrics.cost,
            timeMs: metrics.timeMs
        });
        
        // UI updates in batches to avoid freezing
        if(i % batchSize === 0 || i === maxCombos - 1) {
            let progress = Math.round((i / maxCombos) * 100);
            simProgress.style.width = `${progress}%`;
            
            // Add log log
            const logCombo = combo.map(c => `${c.name}:${c.value}`).join(' | ');
            const logEl = document.createElement('div');
            logEl.className = 'log-line';
            logEl.textContent = `[Run ${i+1}] ${logCombo} => Score: ${metrics.score}`;
            simLogs.appendChild(logEl);
            simLogs.scrollTop = simLogs.scrollHeight;
            
            await new Promise(r => setTimeout(r, 100)); // Sleep
        }
    }
    
    simStatusText.textContent = 'Analyzing results...';
    simProgress.style.width = '100%';
    await new Promise(r => setTimeout(r, 800));
    
    processResults(config, results);
}

// Process and Display Results
function processResults(config, results) {
    // Sort results based on goal
    if(config.goal === 'maximize') {
        results.sort((a, b) => b.score - a.score);
    } else {
        results.sort((a, b) => a.score - b.score);
    }
    
    // Assign ranks
    results.forEach((r, idx) => r.rank = idx + 1);
    
    const bestResult = results[0];
    
    currentExperiment = {
        id: Date.now(),
        date: new Date().toLocaleString(),
        config: config,
        bestResult: bestResult,
        allResults: results
    };
    
    saveToHistory(currentExperiment);
    renderResultsView(currentExperiment);
    switchView('results-view');
}

function renderResultsView(experiment) {
    const { config, bestResult, allResults } = experiment;
    
    resExpName.textContent = config.name;
    bestScoreEl.textContent = bestResult.score;
    bestCostEl.textContent = `$${bestResult.cost} / ${bestResult.timeMs}ms`;
    
    // Best Vars Tags
    bestVarsContainer.innerHTML = '';
    bestResult.combination.forEach(c => {
        const tag = document.createElement('div');
        tag.className = 'best-var-tag';
        tag.innerHTML = `<span>${c.name}:</span> ${c.value}`;
        bestVarsContainer.appendChild(tag);
    });
    
    generateInsights(experiment);
    renderTable(experiment);
    renderCharts(experiment);
    setupWhatIf(experiment);
}

function generateInsights(experiment) {
    const { config, allResults } = experiment;
    insightsList.innerHTML = '';
    
    if(allResults.length < 2) {
        insightsList.innerHTML = '<li>Not enough variations to generate comparative insights.</li>';
        return;
    }
    
    // Top vs Bottom 20%
    const top20Index = Math.max(1, Math.floor(allResults.length * 0.2));
    const topResults = allResults.slice(0, top20Index);
    const bottomResults = config.goal === 'maximize' ? 
        allResults.slice().sort((a,b)=>a.score-b.score).slice(0, top20Index) :
        allResults.slice().sort((a,b)=>b.score-a.score).slice(0, top20Index);
        
    // Look for a variable that consistently appears in top
    const varCountsTop = {};
    topResults.forEach(r => {
        r.combination.forEach(c => {
            const key = `${c.name}:${c.value}`;
            varCountsTop[key] = (varCountsTop[key] || 0) + 1;
        });
    });
    
    let bestInsight = null;
    let maxCount = 0;
    for(const [k, v] of Object.entries(varCountsTop)) {
        if(v > maxCount && v > topResults.length * 0.5) { // present in >50% of top runs
            maxCount = v;
            bestInsight = k;
        }
    }
    
    const li1 = document.createElement('li');
    if(bestInsight) {
        const [vName, vVal] = bestInsight.split(':');
        li1.innerHTML = `<strong>${vName}</strong> setting of <strong>${vVal}</strong> was heavily present in top performing runs.`;
    } else {
        li1.innerHTML = `Performance was highly sensitive to the interaction between multiple variables.`;
    }
    insightsList.appendChild(li1);
    
    const li2 = document.createElement('li');
    const scoreDiff = Math.abs(topResults[0].score - bottomResults[0].score).toFixed(1);
    li2.innerHTML = `There is a <strong>${scoreDiff} point spread</strong> between the best and worst configurations, indicating high optimization potential.`;
    insightsList.appendChild(li2);
    
    const li3 = document.createElement('li');
    li3.innerHTML = `Goal achieved: <strong>${config.goal.toUpperCase()}</strong> strategy effectively converged on score ${topResults[0].score}.`;
    insightsList.appendChild(li3);
}

function renderTable(experiment) {
    // Headers
    tableHeadRow.innerHTML = '<th>Rank</th>';
    experiment.config.variables.forEach(v => {
        tableHeadRow.innerHTML += `<th>${v.name}</th>`;
    });
    tableHeadRow.innerHTML += '<th>Score</th>';
    
    // Body (top 50 max)
    tableBody.innerHTML = '';
    const displayResults = experiment.allResults.slice(0, 50);
    
    displayResults.forEach(r => {
        const tr = document.createElement('tr');
        if(r.rank === 1) tr.className = 'best-row';
        
        let rankClass = r.rank <= 3 ? `rank-${r.rank}` : '';
        let html = `<td><span class="rank-badge ${rankClass}">#${r.rank}</span></td>`;
        
        r.combination.forEach(c => {
            html += `<td>${c.value}</td>`;
        });
        
        html += `<td><strong class="gradient-text">${r.score}</strong></td>`;
        tr.innerHTML = html;
        tableBody.appendChild(tr);
    });
}

function renderCharts(experiment) {
    const minScores = experiment.allResults.slice(0, 50); // top 50 for charts
    
    // Destroy previous instance
    if(charts.scoreChart) charts.scoreChart.destroy();
    if(charts.trendChart) charts.trendChart.destroy();
    
    const ctxScore = document.getElementById('scoreChart').getContext('2d');
    const ctxTrend = document.getElementById('trendChart').getContext('2d');
    
    Chart.defaults.font.family = "'Inter', sans-serif";
    Chart.defaults.color = '#6b7280';
    
    // Sort slightly differently for distribution (bucket scores)
    // Simplified: Just show the scores of the top 30
    const labels = minScores.slice(0, 30).map(r => `Rank ${r.rank}`);
    const data = minScores.slice(0, 30).map(r => r.score);
    
    charts.scoreChart = new Chart(ctxScore, {
        type: 'bar',
        data: {
            labels: labels,
            datasets: [{
                label: 'Score',
                data: data,
                backgroundColor: 'rgba(109, 40, 217, 0.6)',
                borderColor: 'rgba(109, 40, 217, 1)',
                borderWidth: 1,
                borderRadius: 4
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } },
            scales: { y: { beginAtZero: false } }
        }
    });
    
    // Trend chart (simulate chronological run scores)
    // We'll shuffle a bit to look like a training curve converging
    let trendData = experiment.allResults.slice(0,100).map(r => r.score); // original order implicitly? No, they are ranked.
    // Instead let's simulate a learning curve: start bad, get better.
    let curve = [];
    let curIdx = experiment.allResults.length - 1;
    for(let i=0; i<Math.min(50, experiment.allResults.length); i++) {
        // Sample from worse to best to simulate optimization search
        let sample = experiment.allResults[Math.max(0, curIdx)];
        curve.push(sample.score);
        curIdx -= Math.floor(experiment.allResults.length / 50);
    }
    // Add the absolute best at end unconditionally
    curve.push(experiment.bestResult.score);
    
    charts.trendChart = new Chart(ctxTrend, {
        type: 'line',
        data: {
            labels: Array.from({length: curve.length}, (_, i) => `Iter ${i+1}`),
            datasets: [{
                label: 'Optimization Trend',
                data: curve,
                borderColor: '#8b5cf6',
                backgroundColor: 'rgba(139, 92, 246, 0.1)',
                fill: true,
                tension: 0.4
            }]
        },
        options: {
            responsive: true,
            plugins: { legend: { display: false } }
        }
    });
}

function setupWhatIf(experiment) {
    whatifControls.innerHTML = '';
    
    experiment.config.variables.forEach(v => {
        const wrapper = document.createElement('div');
        const label = document.createElement('label');
        label.className = 'help-text';
        label.textContent = v.name;
        
        const select = document.createElement('select');
        select.className = 'whatif-select';
        select.dataset.varName = v.name;
        
        v.values.forEach(val => {
            const opt = document.createElement('option');
            opt.value = val;
            opt.textContent = val;
            
            // Set default to best config
            const bestVal = experiment.bestResult.combination.find(c => c.name === v.name).value;
            if(bestVal === val) opt.selected = true;
            
            select.appendChild(opt);
        });
        
        select.addEventListener('change', updateWhatIf);
        
        wrapper.appendChild(label);
        wrapper.appendChild(select);
        whatifControls.appendChild(wrapper);
    });
    
    updateWhatIf();
}

function updateWhatIf() {
    const selects = document.querySelectorAll('.whatif-select');
    const manualCombo = [];
    
    selects.forEach(s => {
        manualCombo.push({ name: s.dataset.varName, value: s.value });
    });
    
    // Find if this combo ran, to get exact simulated score
    let found = currentExperiment.allResults.find(r => {
        return r.combination.every(rc => {
            let userSelection = manualCombo.find(mc => mc.name === rc.name);
            return userSelection && userSelection.value === rc.value;
        });
    });
    
    if(found) {
        whatifPrediction.textContent = found.score;
    } else {
        // Fallback simulate
        let sim = calculateScore(manualCombo, currentExperiment.config.goal, false);
        whatifPrediction.textContent = sim.score + " (Est)";
    }
}

// Local Storage
function saveToHistory(experiment) {
    let history = JSON.parse(localStorage.getItem('autolab_history')) || [];
    history.push(experiment);
    localStorage.setItem('autolab_history', JSON.stringify(history));
}

function loadHistory() {
    const list = document.getElementById('history-list');
    const noMsg = document.getElementById('no-history-msg');
    list.innerHTML = '';
    
    let history = JSON.parse(localStorage.getItem('autolab_history')) || [];
    
    if(history.length === 0) {
        noMsg.classList.remove('hidden');
        return;
    } else {
        noMsg.classList.add('hidden');
    }
    
    // Reverse to show newest first
    history.reverse().forEach(exp => {
        const card = document.createElement('div');
        card.className = 'glass-card-inner history-card slide-up';
        
        card.innerHTML = `
            <div class="history-title">${exp.config.name}</div>
            <div class="history-meta">
                <span>Goal: ${exp.config.goal}</span>
                <span>${exp.date}</span>
            </div>
            <div class="mt-2 text-sm text-muted">
                Best Score: <strong class="gradient-text">${exp.bestResult.score}</strong>
            </div>
        `;
        
        card.addEventListener('click', () => {
            currentExperiment = exp;
            renderResultsView(exp);
            switchView('results-view');
        });
        
        list.appendChild(card);
    });
}
