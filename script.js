// script.js

// Initialize Lucide Icons
lucide.createIcons();

// State
let currentFilter = 'today';
let currentList = null;
let currentSort = 'date';

let tasks = JSON.parse(localStorage.getItem('apple_tasks')) || [
    { id: '1', text: 'Review quarterly design systems', completed: false, date: new Date().toISOString(), createdAt: new Date().toISOString(), list: 'Work', flagged: true },
    { id: '2', text: 'Prepare Vision Pro presentation', completed: true, date: new Date().toISOString(), createdAt: new Date().toISOString(), list: 'Work', flagged: false },
    { id: '3', text: 'Sync with the engineering team', completed: false, date: new Date().toISOString(), createdAt: new Date().toISOString(), list: 'Personal', flagged: false }
];

let lists = JSON.parse(localStorage.getItem('apple_lists')) || [
    { name: 'Personal', color: 'var(--apple-blue)' },
    { name: 'Work', color: 'var(--apple-purple)' },
    { name: 'Health', color: 'var(--apple-green)' }
];

// DOM Elements
const taskListEl = document.getElementById('task-list');
const newTaskInput = document.getElementById('new-task-input');
const taskDateInput = document.getElementById('task-date-input');
const taskPriorityInput = document.getElementById('task-priority-input');
const currentDateEl = document.getElementById('current-date');
const todayCountEl = document.getElementById('today-count');
const progressPercentageEl = document.getElementById('progress-percentage');
const completedCountEl = document.getElementById('completed-count');
const totalCountEl = document.getElementById('total-count');
const progressRing = document.querySelector('.ring-progress');
const streakCountEl = document.getElementById('streak-count');
const weeklyCompletedCountEl = document.getElementById('weekly-completed-count');
const listsNavEl = document.getElementById('lists-nav');
const addListBtn = document.querySelector('.add-list-btn');

// Sound Generation (Web Audio API)
let audioCtx;
const initAudio = () => {
    if (!audioCtx) {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
};

const playDing = () => {
    initAudio();
    const osc = audioCtx.createOscillator();
    const gainNode = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(800, audioCtx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(1200, audioCtx.currentTime + 0.1);
    gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
    gainNode.gain.linearRampToValueAtTime(0.3, audioCtx.currentTime + 0.05);
    gainNode.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.3);
    osc.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + 0.3);
};

const playSwoosh = () => {
    initAudio();
    const bufferSize = audioCtx.sampleRate * 0.3;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
    }
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    const bandpass = audioCtx.createBiquadFilter();
    bandpass.type = 'bandpass';
    bandpass.frequency.value = 1000;
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    noise.connect(bandpass);
    bandpass.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    noise.start();
};

const saveLists = () => {
    localStorage.setItem('apple_lists', JSON.stringify(lists));
};

const renderLists = () => {
    listsNavEl.innerHTML = '<h3 class="group-title">My Lists</h3>';
    lists.forEach(list => {
        const listEl = document.createElement('a');
        listEl.href = '#';
        listEl.className = `nav-item ${currentList === list.name ? 'active' : ''}`;
        listEl.dataset.list = list.name;
        listEl.innerHTML = `
            <div style="display: flex; align-items: center; gap: 12px; flex: 1;">
                <div class="list-color" style="background: ${list.color};"></div>
                <span>${escapeHTML(list.name)}</span>
            </div>
            <button class="list-delete-btn" aria-label="Delete List" data-list="${escapeHTML(list.name)}">
                <i data-lucide="x" style="width: 14px; height: 14px;"></i>
            </button>
        `;
        listsNavEl.appendChild(listEl);
    });

    // Initialize Lucide icons for new lists
    lucide.createIcons();

    document.querySelectorAll('.list-delete-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const listName = btn.dataset.list;
            
            if (confirm(`Are you sure you want to delete the "${listName}" list? All tasks inside will be moved to Trash.`)) {
                lists = lists.filter(l => l.name !== listName);
                
                // Soft delete all tasks in this list
                tasks.forEach(t => {
                    if (t.list === listName) t.deleted = true;
                });
                
                if (currentList === listName) {
                    currentList = null;
                    currentFilter = 'all';
                }
                
                saveLists();
                saveTasks();
                renderLists();
                renderTasks();
            }
        });
    });

    document.querySelectorAll('#lists-nav .nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');
            currentList = item.dataset.list;
            currentFilter = null;
            renderTasks();
        });
    });
};

// Initialize Date
const initDate = () => {
    const options = { weekday: 'long', month: 'long', day: 'numeric' };
    currentDateEl.textContent = new Date().toLocaleDateString('en-US', options);
};

// Save to Local Storage
const saveTasks = () => {
    localStorage.setItem('apple_tasks', JSON.stringify(tasks));
    updateStats();
};

// Render Tasks
const renderTasks = () => {
    taskListEl.innerHTML = '';
    const viewTitle = document.getElementById('view-title');
    
    // Filter tasks
    let filteredTasks = tasks.filter(task => {
        if (currentList) {
            viewTitle.textContent = currentList;
            return task.list === currentList;
        }
        
        const todayStr = new Date().toISOString().split('T')[0];
        const taskDateStr = task.date ? task.date.split('T')[0] : '';

        if (currentFilter === 'trash') {
            viewTitle.textContent = 'Trash';
            return task.deleted;
        }
        if (task.deleted) return false;

        switch (currentFilter) {
            case 'today':
                viewTitle.textContent = 'Today';
                return taskDateStr === todayStr || !taskDateStr; 
            case 'upcoming':
                viewTitle.textContent = 'Scheduled';
                return taskDateStr > todayStr && !task.completed;
            case 'flagged':
                viewTitle.textContent = 'Flagged';
                return task.flagged;
            case 'all':
                viewTitle.textContent = 'All Tasks';
                return true;
            default:
                return true;
        }
    });

    // Sort tasks
    filteredTasks.sort((a, b) => {
        if (currentSort === 'name') {
            return a.text.localeCompare(b.text);
        } else if (currentSort === 'status') {
            return a.completed === b.completed ? 0 : a.completed ? 1 : -1;
        } else {
            // Sort by Date (newest first)
            return new Date(b.date || 0) - new Date(a.date || 0);
        }
    });
    
    filteredTasks.forEach(task => {
        const taskItem = document.createElement('div');
        taskItem.className = `task-item ${task.completed ? 'completed' : ''}`;
        taskItem.dataset.id = task.id;
        
        // Format Dates
        let scheduledHtml = '';
        if (task.date) {
            const dateObj = new Date(task.date);
            const formattedDate = dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            scheduledHtml = `<span class="task-date"><i data-lucide="calendar" style="width: 12px; height: 12px; margin-right: 4px; display: inline-block; vertical-align: middle;"></i>Scheduled: ${formattedDate}</span>`;
        }

        let createdHtml = '';
        if (task.createdAt || task.date) {
            const createDateObj = new Date(task.createdAt || task.date);
            const createdFormatted = createDateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            createdHtml = `<span class="task-date" style="color: var(--text-tertiary);"><i data-lucide="clock" style="width: 12px; height: 12px; margin-right: 4px; display: inline-block; vertical-align: middle;"></i>Created: ${createdFormatted}</span>`;
        }

        const dateHtml = `<div style="display: flex; gap: 12px;">${scheduledHtml}${createdHtml}</div>`;

        // Get list color dynamically
        const listObj = lists.find(l => l.name === task.list);
        const indicatorColor = listObj ? listObj.color : 'var(--text-tertiary)';

        // Priority dot
        let priorityDot = '';
        if (task.priority === 'low') priorityDot = '<span class="priority-dot">🟡</span>';
        if (task.priority === 'medium') priorityDot = '<span class="priority-dot">🟠</span>';
        if (task.priority === 'high') priorityDot = '<span class="priority-dot">🔴</span>';

        taskItem.innerHTML = `
            <input type="checkbox" class="checkbox" ${task.completed ? 'checked' : ''} ${currentFilter === 'trash' ? 'disabled' : ''}>
            <div class="task-content">
                <span class="task-text">${priorityDot}${escapeHTML(task.text)}</span>
                ${dateHtml}
            </div>
            <div class="task-actions">
                ${currentFilter === 'trash' ? `
                    <button class="restore-btn" aria-label="Restore Task">
                        <i data-lucide="rotate-ccw" style="width: 18px; height: 18px;"></i>
                    </button>
                ` : `
                    <button class="flag-btn ${task.flagged ? 'active' : ''}" aria-label="Flag Task">
                        <i data-lucide="flag" style="width: 18px; height: 18px; ${task.flagged ? 'fill: currentColor;' : ''}"></i>
                    </button>
                `}
                <button class="delete-btn" aria-label="Delete Task">
                    <i data-lucide="trash-2" style="width: 18px; height: 18px;"></i>
                </button>
            </div>
            <div class="task-list-indicator" style="background: ${indicatorColor};"></div>
        `;
        
        taskListEl.appendChild(taskItem);
    });

    // Re-initialize icons for newly added elements
    lucide.createIcons();
    
    // Add event listeners to new elements
    document.querySelectorAll('.checkbox').forEach(checkbox => {
        checkbox.addEventListener('change', toggleTask);
    });
    
    document.querySelectorAll('.flag-btn').forEach(btn => {
        btn.addEventListener('click', toggleFlag);
    });
    
    document.querySelectorAll('.restore-btn').forEach(btn => {
        btn.addEventListener('click', restoreTask);
    });
    
    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', deleteTask);
    });

    document.querySelectorAll('.task-text').forEach(textEl => {
        textEl.addEventListener('dblclick', enableInlineEdit);
    });

    updateStats(filteredTasks);
};

// Inline Edit Logic
const enableInlineEdit = (e) => {
    const textSpan = e.target.closest('.task-text');
    if (!textSpan) return;
    const taskItem = textSpan.closest('.task-item');
    const taskId = taskItem.dataset.id;
    const task = tasks.find(t => t.id === taskId);
    if (!task || task.completed || currentFilter === 'trash') return;

    const input = document.createElement('input');
    input.type = 'text';
    input.value = task.text;
    input.className = 'edit-input';
    
    textSpan.replaceWith(input);
    input.focus();
    
    const saveEdit = () => {
        if (input.value.trim()) {
            task.text = input.value.trim();
            saveTasks();
        }
        renderTasks();
    };
    
    input.addEventListener('blur', saveEdit);
    input.addEventListener('keypress', (ev) => {
        if (ev.key === 'Enter') {
            input.removeEventListener('blur', saveEdit);
            saveEdit();
        }
    });
};

// Add Task
const addTask = (text) => {
    if (!text.trim()) return;
    
    const priority = taskPriorityInput.value !== 'none' ? taskPriorityInput.value : null;

    const newTask = {
        id: Date.now().toString(),
        text: text.trim(),
        completed: false,
        date: taskDateInput.value ? new Date(taskDateInput.value).toISOString() : new Date().toISOString(),
        createdAt: new Date().toISOString(),
        list: currentList || 'Personal',
        flagged: currentFilter === 'flagged',
        priority: priority
    };
    
    tasks.unshift(newTask); // Add to top
    saveTasks();
    renderTasks();
    newTaskInput.value = '';
    taskDateInput.value = '';
    taskPriorityInput.value = 'none';
};

// Toggle Task
const toggleTask = (e) => {
    const taskItem = e.target.closest('.task-item');
    const taskId = taskItem.dataset.id;
    const task = tasks.find(t => t.id === taskId);
    
    if (task) {
        task.completed = e.target.checked;
        if (task.completed) {
            taskItem.classList.add('completed');
        } else {
            taskItem.classList.remove('completed');
        }
        saveTasks();
        // Delay full re-render slightly to allow CSS animation to play
        setTimeout(renderTasks, 300);
    }
};

// Toggle Flag
const toggleFlag = (e) => {
    const taskItem = e.target.closest('.task-item');
    const taskId = taskItem.dataset.id;
    const task = tasks.find(t => t.id === taskId);
    
    if (task) {
        task.flagged = !task.flagged;
        saveTasks();
        renderTasks();
    }
};

// Restore Task
const restoreTask = (e) => {
    const taskItem = e.target.closest('.task-item');
    const taskId = taskItem.dataset.id;
    const task = tasks.find(t => t.id === taskId);
    
    if (task) {
        task.deleted = false;
        saveTasks();
        renderTasks();
    }
};

// Delete Task
const deleteTask = (e) => {
    const taskItem = e.target.closest('.task-item');
    const taskId = taskItem.dataset.id;
    const task = tasks.find(t => t.id === taskId);
    
    // Animate out
    taskItem.style.transform = 'translateX(20px)';
    taskItem.style.opacity = '0';
    
    setTimeout(() => {
        if (currentFilter === 'trash') {
            tasks = tasks.filter(t => t.id !== taskId);
        } else {
            if (task) task.deleted = true;
        }
        playSwoosh();
        saveTasks();
        renderTasks();
    }, 200);
};

// Update Statistics & Progress Ring
const updateStats = (filteredList = tasks) => {
    // Exclude deleted tasks from general stats
    const activeTasks = tasks.filter(t => !t.deleted);
    const activeFilteredList = filteredList.filter(t => !t.deleted);

    const total = activeFilteredList.length;
    const completed = activeFilteredList.filter(t => t.completed).length;
    
    const todayTasks = activeTasks.filter(t => t.date && t.date.split('T')[0] === new Date().toISOString().split('T')[0]);
    const completedToday = todayTasks.filter(t => t.completed).length;
    todayCountEl.textContent = todayTasks.length;
    
    // Confetti logic
    if (todayTasks.length > 0 && completedToday === todayTasks.length) {
        if (window.confetti && !window.confettiFiredToday) {
            confetti({ particleCount: 150, spread: 80, origin: { y: 0.5 } });
            window.confettiFiredToday = true;
        }
    } else {
        window.confettiFiredToday = false;
    }
    
    completedCountEl.textContent = completed;
    totalCountEl.textContent = total;
    
    let percentage = 0;
    if (total > 0) {
        percentage = Math.round((completed / total) * 100);
    }
    
    progressPercentageEl.textContent = `${percentage}%`;
    
    // Update SVG Ring (circumference is 314)
    const circumference = 314;
    const offset = circumference - (percentage / 100) * circumference;
    progressRing.style.strokeDashoffset = offset;

    // Calculate Insights (Globally for active tasks)
    const now = new Date();
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    
    const completedThisWeek = activeTasks.filter(t => t.completed && new Date(t.date) >= oneWeekAgo).length;
    weeklyCompletedCountEl.textContent = completedThisWeek;

    // Simplified Streak Calculation (Tasks completed in the last X days consecutively)
    let streak = 0;
    let checkDate = new Date();
    while (true) {
        const dateStr = checkDate.toISOString().split('T')[0];
        const hasCompletedOnDate = activeTasks.some(t => t.completed && t.date && t.date.split('T')[0] === dateStr);
        if (hasCompletedOnDate) {
            streak++;
            checkDate.setDate(checkDate.getDate() - 1);
        } else {
            // Check if today is just 0 and yesterday was hit, so we don't break streak if they haven't started today
            if (streak === 0) {
                checkDate.setDate(checkDate.getDate() - 1);
                const hasCompletedYesterday = activeTasks.some(t => t.completed && t.date && t.date.split('T')[0] === checkDate.toISOString().split('T')[0]);
                if (!hasCompletedYesterday) break;
            } else {
                break;
            }
        }
    }
    streakCountEl.textContent = `${streak} Days`;
};

// Theme Toggle (Liquid Dark)
const themeToggle = document.getElementById('theme-toggle');
const themeTitle = document.getElementById('theme-title');
const themeSubtitle = document.getElementById('theme-subtitle');
const themeIcon = document.getElementById('theme-icon');
const savedTheme = localStorage.getItem('apple_theme');

const updateThemeUI = (isDark) => {
    if (isDark) {
        themeTitle.textContent = 'Liquid Dark';
        themeSubtitle.textContent = 'Toggle light theme';
        themeIcon.setAttribute('data-lucide', 'moon');
    } else {
        themeTitle.textContent = 'Liquid White';
        themeSubtitle.textContent = 'Toggle dark theme';
        themeIcon.setAttribute('data-lucide', 'sun');
    }
    lucide.createIcons();
};

// Initial Load
if (savedTheme === 'dark') {
    document.body.classList.add('dark-theme');
    themeToggle.classList.add('active');
    updateThemeUI(true);
} else {
    updateThemeUI(false);
}

themeToggle.addEventListener('click', () => {
    themeToggle.classList.toggle('active');
    const isDark = document.body.classList.toggle('dark-theme');
    localStorage.setItem('apple_theme', isDark ? 'dark' : 'light');
    updateThemeUI(isDark);
});

// Event Listeners
newTaskInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        addTask(e.target.value);
    }
});

// Navigation Filter & Lists
document.querySelectorAll('#main-nav .nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
        e.preventDefault();
        document.querySelectorAll('.nav-item').forEach(nav => nav.classList.remove('active'));
        item.classList.add('active');
        currentFilter = item.dataset.filter;
        currentList = null;
        renderTasks();
    });
});

// Add List Event
const appleColors = [
    'var(--apple-blue)', 'var(--apple-green)', 'var(--apple-indigo)', 
    'var(--apple-orange)', 'var(--apple-pink)', 'var(--apple-purple)', 
    'var(--apple-red)', 'var(--apple-teal)', 'var(--apple-yellow)'
];

addListBtn.addEventListener('click', () => {
    const listName = prompt('Enter new list name:');
    if (listName && listName.trim()) {
        const nameStr = listName.trim();
        if (!lists.some(l => l.name.toLowerCase() === nameStr.toLowerCase())) {
            const randomColor = appleColors[Math.floor(Math.random() * appleColors.length)];
            lists.push({ name: nameStr, color: randomColor });
            saveLists();
            renderLists();
        } else {
            alert('A list with this name already exists.');
        }
    }
});

// Dropdown & Sorting
const sortBtn = document.getElementById('sort-btn');
const sortMenu = document.getElementById('sort-menu');

sortBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    sortMenu.classList.toggle('show');
});

document.addEventListener('click', () => {
    sortMenu.classList.remove('show');
});

document.querySelectorAll('.dropdown-item').forEach(item => {
    item.addEventListener('click', () => {
        currentSort = item.dataset.sort;
        renderTasks();
    });
});

// Utility to prevent XSS
function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
}

// Initial Run
initDate();
renderLists();
renderTasks();
