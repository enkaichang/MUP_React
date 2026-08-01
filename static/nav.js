// Theme Logic — 三態循環：亮色 → 暗色 → 自動（跟隨裝置）→ 亮色 → …
function applyTheme(isDark, isAuto) {
    document.documentElement.classList.toggle('dark-mode', isDark);
    const themeIcon = document.getElementById('theme-icon');
    if (themeIcon) {
        if (isAuto) {
            themeIcon.innerText = 'brightness_auto';
        } else {
            themeIcon.innerText = isDark ? 'light_mode' : 'dark_mode';
        }
    }
}

(function () {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme) {
        applyTheme(savedTheme === 'dark', false);
    } else {
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        applyTheme(mq.matches, true);
        mq.addEventListener('change', (e) => {
            if (!localStorage.getItem('theme')) {
                applyTheme(e.matches, true);
            }
        });
    }
})();

function toggleTheme() {
    const savedTheme = localStorage.getItem('theme');
    if (!savedTheme) {
        // 自動 → 亮色
        localStorage.setItem('theme', 'light');
        applyTheme(false, false);
    } else if (savedTheme === 'light') {
        // 亮色 → 暗色
        localStorage.setItem('theme', 'dark');
        applyTheme(true, false);
    } else {
        // 暗色 → 自動
        localStorage.removeItem('theme');
        const mq = window.matchMedia('(prefers-color-scheme: dark)');
        applyTheme(mq.matches, true);
    }
}

function add_navbar(buttons, options) {
    const navElement = document.getElementById('navbar');
    if (!navElement) return;

    const savedTheme = localStorage.getItem('theme');
    const isDark = document.documentElement.classList.contains('dark-mode');
    const themeIconName = savedTheme ? (isDark ? 'light_mode' : 'dark_mode') : 'brightness_auto';
    const showSearch = options && options.search;

    const searchHtml = showSearch ? `
        <div id="search-capsule" class="search-capsule">
            <button id="search-toggle-btn" onclick="toggleSearch()" class="search-capsule-btn">
                <span class="material-symbols-outlined" style="font-size:20px">search</span>
            </button>
            <input id="nav-search-input" type="text" placeholder="搜尋..." class="search-capsule-input">
            <button id="search-close-btn" onclick="toggleSearch()" class="search-capsule-close">
                <span class="material-symbols-outlined" style="font-size:18px">close</span>
            </button>
        </div>` : '';

    navElement.innerHTML = `
    <div class="flex justify-between items-center floating-nav relative shadow-sm">
        <div class="flex items-center space-x-4">
            <a href="/" class="flex items-center p-1.2 mr-2">
                <img src="/static/logo.png" alt="logo" class="w-12 h-12 m-0">
                <span class="font-black text-sm leading-[0.8] text-main">
                    數學無法黨<br/>
                    <span class="text-[0.5rem] opacity-70">MATHEMATIC<br/>UNSTOPPABLE <span class="text-xs font-bold text-gray-500 ml-0" style="font-family: 'Times New Roman'">Dev</span></span>
                </span>
            </a>
            <div id="nav-buttons" class="hidden md:flex items-center space-x-2"></div>
        </div>

        <div class="flex items-center ml-2 md:ml-4 space-x-2">
            ${searchHtml}
            <button onclick="toggleTheme()" class="p-2 text-main hover:bg-[var(--Dropdown-Hover)] rounded-full transition-colors flex items-center justify-center">
                <span id="theme-icon" class="material-symbols-outlined text-2xl">${themeIconName}</span>
            </button>
            <div id="auth-section">
                <div id="auth-buttons" class="flex items-center gap-1">
                    <button onclick="window.location.href='/login_page?next='+window.location.pathname" class="btn-primary px-3 md:px-4 py-2 text-xs md:text-sm font-medium whitespace-nowrap">登入</button>
                </div>
                <div id="user-profile" class="relative hidden group z-50">
                    <button id="avatar-circle" class="w-9 h-9 rounded-full bg-gradient-to-br from-[var(--Primary)] to-[var(--Secondary)] text-white font-bold flex items-center justify-center shadow-md hover:shadow-lg transition-all transform hover:scale-105 cursor-pointer">U</button>
                    <div id="user-dropdown" class="hidden absolute right-0 mt-2 w-48 bg-[var(--Dropdown-Bg)] rounded-xl shadow-xl border border-[var(--Nav-Border)] py-2">
                        <div class="px-4 py-2 border-b border-[var(--Nav-Border)] mb-1">
                            <p class="text-[10px] text-gray-400 uppercase tracking-wider">帳號管理</p>
                            <p id="dropdown-username" class="text-sm font-bold text-gray-700 dark:text-gray-200 truncate">Username</p>
                        </div>
                        <a href="/my_dashboard" class="dropdown-item block px-4 py-2 text-sm text-[var(--Text)] hover:bg-[var(--Dropdown-Hover)] transition-colors"><span class="material-symbols-outlined text-sm mr-2">person</span> 我的主頁</a>
                        <button id="nav-write-article" onclick="window.location.href='/edit_article/new'" class="dropdown-item w-full text-left block px-4 py-2 text-sm text-[var(--Text)] hover:bg-[var(--Dropdown-Hover)] transition-colors hidden"><span class="material-symbols-outlined text-sm mr-2">edit_note</span> 撰寫新文章</button>
                        <div class="border-t border-[var(--Nav-Border)] my-1"></div>
                        <button onclick="handleLogout()" class="dropdown-item w-full text-left block px-4 py-2 text-sm text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"><span class="material-symbols-outlined text-sm mr-2">logout</span> 登出帳號</button>
                    </div>
                </div>
            </div>
            <button id="mobile-menu-btn" class="md:hidden p-2 text-main hover:bg-[var(--Dropdown-Hover)] rounded-lg transition-colors">
                <span class="material-symbols-outlined text-2xl">menu</span>
            </button>
        </div>
        <div id="mobile-nav-dropdown" class="hidden absolute top-full left-0 w-full bg-[var(--Dropdown-Bg)] shadow-lg border-t border-[var(--Nav-Border)] md:hidden z-40 flex-col p-2 rounded-b-xl animate-fade-in-down"></div>
    </div>`;

    const desktopContainer = document.getElementById('nav-buttons');
    const mobileContainer = document.getElementById('mobile-nav-dropdown');
    const menuBtn = document.getElementById('mobile-menu-btn');

    if (buttons && buttons.length > 0) {
        buttons.forEach(btn => {
            const attr = `${btn.href ? `href="${btn.href}"` : ''} ${btn.onclick ? `onclick="${btn.onclick}"` : ''}`;
            desktopContainer.innerHTML += `<a class="px-4 py-2 text-sm font-medium text-gray-600 dark:text-gray-300 hover:text-[var(--Primary)] transition-colors nav-item" ${attr}>${btn.text}</a>`;
            mobileContainer.innerHTML += `<a class="w-full text-left px-4 py-3 text-sm font-medium text-gray-600 dark:text-gray-300 hover:bg-[var(--Dropdown-Hover)] hover:text-[var(--Primary)] rounded-lg transition-colors block border-b border-[var(--Nav-Border)] last:border-0" ${attr}>${btn.text}</a>`;
        });
    } else {
        menuBtn?.classList.add('hidden');
    }

    menuBtn?.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = mobileContainer.classList.toggle('hidden');
        mobileContainer.classList.toggle('flex', !isHidden);
        menuBtn.innerHTML = `<span class="material-symbols-outlined text-2xl">${isHidden ? 'menu' : 'close'}</span>`;
    });

    document.addEventListener('click', (e) => {
        if (!mobileContainer?.contains(e.target) && !menuBtn?.contains(e.target)) {
            mobileContainer?.classList.add('hidden');
            mobileContainer?.classList.remove('flex');
            if (menuBtn) menuBtn.innerHTML = '<span class="material-symbols-outlined text-2xl">menu</span>';
        }
    });
}

function handleLogout() {
    fetch('/logout').then(() => {
        window.location.reload();
    });
}

function toggleSearch() {
    const capsule = document.getElementById('search-capsule');
    const input = document.getElementById('nav-search-input');
    if (!capsule || !input) return;

    const isOpen = capsule.classList.toggle('search-capsule-open');
    if (isOpen) {
        input.focus();
    } else {
        input.value = '';
        input.dispatchEvent(new Event('input'));
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const navSearchInput = document.getElementById('nav-search-input');
    if (navSearchInput) {
        navSearchInput.addEventListener('input', () => {
            const mainSearchInput = document.getElementById('search-input');
            if (mainSearchInput) {
                mainSearchInput.value = navSearchInput.value;
                mainSearchInput.dispatchEvent(new Event('input'));
            }
        });

        navSearchInput.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                toggleSearch();
            }
        });
    }

    document.addEventListener('click', (e) => {
        const capsule = document.getElementById('search-capsule');
        if (capsule && capsule.classList.contains('search-capsule-open') && !capsule.contains(e.target)) {
            capsule.classList.remove('search-capsule-open');
            if (navSearchInput) {
                navSearchInput.value = '';
                navSearchInput.dispatchEvent(new Event('input'));
            }
        }
    });
});
