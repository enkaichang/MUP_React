import Link from 'next/link';

export const metadata = {
  title: '成為數友 | 會員專屬進階功能 - 數學無法黨',
  description: '數學無法黨會員進階功能說明，免費註冊帳號即可享有留言回覆、表達支持與反對立場、參與議題公投及進行配對辯論等功能。',
};

export default function MemberBenefitsPage() {
  return (
    <div className="max-w-5xl mx-auto px-6 md:px-12 pt-8 md:pt-16 pb-20">
      {/* Hero 標題區塊 */}
      <div className="text-center max-w-3xl mx-auto mb-16 space-y-4">
        <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 text-xs md:text-sm font-bold tracking-wider uppercase">
          {/* We can use standard SVG icons or simple unicode/text instead of material symbols for better performance or integrate an icon library later */}
          <span className="font-semibold">★</span>
          <span>會員進階功能說明</span>
        </div>
        <h1 className="text-3xl md:text-5xl font-black leading-tight text-gray-900 dark:text-white tracking-tight">
          成為數友，解鎖完整互動與辯論體驗
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base leading-relaxed max-w-2xl mx-auto">
          免費註冊帳號即可享有留言回覆、表達支持與反對立場、參與議題公投及進行配對辯論等功能。
        </p>
      </div>

      {/* 進階功能網格區 */}
      <div className="grid md:grid-cols-2 gap-8 mb-16">
        {/* 功能 1: 留言互動與發表 */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl flex flex-col justify-between shadow-sm hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-6">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z" />
              </svg>
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white mb-3">留言與互動討論</h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-4">
              登入後可在各文章下方發表回覆與討論，對其他人的留言進行「支持」或「反對」表態，並可為心儀的文章點擊愛心。
            </p>
            <ul className="space-y-3 text-xs md:text-sm text-gray-600 dark:text-gray-300">
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>文章下方發表回覆與多層次留言</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>留言「支持 / 反對」表態功能</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>點擊文章愛心</span>
              </li>
            </ul>
          </div>
        </div>

        {/* 功能 2: 辯論大廳與 AI 裁判 */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl flex flex-col justify-between shadow-sm hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-6">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" />
              </svg>
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white mb-3">辯論大廳與 AI 裁判</h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-4">
              加入辯論配對佇列，與持相反立場的數友展開線上實時辯論，賽後由 AI 裁判給予客觀分析與評分。
            </p>
            <ul className="space-y-3 text-xs md:text-sm text-gray-600 dark:text-gray-300">
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>自動配對與相反立場辯論對決</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>自訂公開或私密邀請辯論房間</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>賽後 AI 裁判評分與講評</span>
              </li>
            </ul>
          </div>
        </div>

        {/* 功能 3: 公投投票與辯論連動 */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl flex flex-col justify-between shadow-sm hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-6">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white mb-3">議題公投與立場配對</h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-4">
              登入後可參與文章附加的公投題目表達個人立場，並能一鍵以該投票立場發起辯論配對。
            </p>
            <ul className="space-y-3 text-xs md:text-sm text-gray-600 dark:text-gray-300">
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>參與文章公投題目投票</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>投票後直接發起相反立場配對辯論</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>隨時調整或切換投票選擇</span>
              </li>
            </ul>
          </div>
        </div>

        {/* 功能 4: 個人主頁與數據查詢 */}
        <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl flex flex-col justify-between shadow-sm hover:border-blue-500 dark:hover:border-blue-500 hover:shadow-xl transition-all duration-300 transform hover:-translate-y-1">
          <div>
            <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-900/20 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-6">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
              </svg>
            </div>
            <h3 className="text-xl md:text-2xl font-bold text-gray-900 dark:text-white mb-3">個人專屬儀表板</h3>
            <p className="text-gray-500 dark:text-gray-400 text-sm leading-relaxed mb-4">
              擁有專屬個人主頁，紀錄發言歷程與辯論戰績，並可瀏覽站內整合的 Lymetix AI 神經網路股價預測等數據模組。
            </p>
            <ul className="space-y-3 text-xs md:text-sm text-gray-600 dark:text-gray-300">
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>專屬個人檔案與歷史討論紀錄</span>
              </li>
              <li className="flex items-center gap-3">
                <svg className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" fill="currentColor" viewBox="0 0 20 20"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd"></path></svg>
                <span>瀏覽 Lymetix AI 神經網路預測數據</span>
              </li>
            </ul>
          </div>
        </div>
      </div>

      {/* 底部號召註冊區塊 (CTA) */}
      <div className="relative overflow-hidden rounded-3xl bg-blue-600 p-8 md:p-12 text-white shadow-xl text-center max-w-4xl mx-auto">
        <div className="relative z-10 space-y-6">
          <h2 className="text-2xl md:text-4xl font-black tracking-tight text-white">
            準備好加入數學無法黨了嗎？
          </h2>
          <p className="text-blue-100 text-sm md:text-base max-w-xl mx-auto leading-relaxed">
            只需免費建立帳號，即可享受完整的互動留言、公投投票與辯論配對功能。
          </p>
          <div className="flex flex-col sm:flex-row justify-center items-center gap-4 pt-2">
            <Link
              href="/register"
              className="w-full sm:w-auto px-8 py-3.5 bg-white text-blue-600 font-extrabold text-sm md:text-base rounded-full hover:bg-gray-50 transition-all shadow-md text-center"
            >
              立即免費註冊
            </Link>
            <Link
              href="/login"
              className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-8 py-3.5 bg-blue-800/70 hover:bg-blue-900/80 text-white border border-white/50 font-bold text-sm md:text-base rounded-full transition-all text-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-blue-600"
            >
              已有帳號？前往登入
            </Link>
          </div>
        </div>
        <div className="absolute -right-10 -bottom-10 opacity-10 pointer-events-none">
          <svg className="w-64 h-64 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M4 10h3v7H4zM10.5 10h3v7h-3zM2 19h20v3H2zM17 10h3v7h-3zM12 1L2 6v2h20V6z" />
          </svg>
        </div>
      </div>
    </div>
  );
}
