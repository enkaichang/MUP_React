function initLogin() {
    fetch('/get_current_user')
        .then(r => r.json())
        .then(data => {
            const authBtn = document.getElementById('auth-buttons');
            const profile = document.getElementById('user-profile');
            const avatar = document.getElementById('avatar-circle');
            const dropdown = document.getElementById('user-dropdown');
            const dropdownUsername = document.getElementById('dropdown-username');

            if (!authBtn || !profile) return; // Navbar elements are not loaded yet or do not exist on this page

            if (data.logged_in) {
                window.current_user = data.username;
                authBtn.classList.add('hidden');
                profile.classList.remove('hidden');

                // 設定資訊
                if (avatar) avatar.innerText = data.initial;
                if (dropdownUsername) dropdownUsername.innerText = data.username;

                if (data.is_official) {
                    const writeBtn = document.getElementById('nav-write-article');
                    if (writeBtn) writeBtn.classList.remove('hidden');

                    if (!document.getElementById('nav-article-selection')) {
                        const articleSelectionBtn = document.createElement('a');
                        articleSelectionBtn.id = 'nav-article-selection';
                        articleSelectionBtn.href = "/forum_article_selection";
                        articleSelectionBtn.className = "dropdown-item block px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition-colors";
                        articleSelectionBtn.innerHTML = '<span class="material-symbols-outlined text-sm mr-2">article</span> 後台管理';

                        const divider = dropdown.querySelector('.border-t');
                        if (divider) {
                            dropdown.insertBefore(articleSelectionBtn, divider);
                        } else {
                            dropdown.appendChild(articleSelectionBtn);
                        }
                    }
                }

                // 點擊頭像切換選單
                if (avatar && dropdown) {
                    avatar.onclick = (e) => {
                        e.stopPropagation(); // 防止冒泡到 document
                        dropdown.classList.toggle('hidden');
                    };
                }

                // 點擊頁面其他地方關閉選單
                document.addEventListener('click', (e) => {
                    if (profile && dropdown && !profile.contains(e.target)) {
                        dropdown.classList.add('hidden');
                    }
                });

            } else {
                authBtn.classList.remove('hidden');
                profile.classList.add('hidden');
            }
        });
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLogin);
} else {
    initLogin();
}