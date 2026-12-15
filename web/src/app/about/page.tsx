import Link from 'next/link';

export const metadata = {
  title: '網站由來 | 數學無法黨',
  description: '數學無法黨的歷史與網站沿革',
};

export default function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 md:px-12 pt-8 md:pt-16 pb-12">
      {/* 標題區 */}
      <div className="mb-10">
        <h1 className="text-gray-900 dark:text-white text-4xl md:text-6xl font-black mb-4">
          網站由來
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base tracking-wider">
          SITE ORIGIN & HISTORY / 數學無法黨
        </p>
      </div>

      {/* 各章節 */}
      <div className="space-y-6">
        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">01</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">網站初期</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            網站開發者 <strong>Okaj</strong> 在 2025 初自學HTML、CSS，為黨主席{' '}
            <strong>奇異果</strong> 開發了一套功能陽春的社群網站，然而黨主席{' '}
            <strong>奇異果</strong> 有眼不識泰山，竟打槍當時為初學者的 <strong>Okaj</strong>，使網站計劃暫時擱置。
          </p>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mt-4">
            2025 年暑假數學無法黨組織架構逐漸成形，因此黨內萌生了「發揚吾黨精神」的想法，於是{' '}
            <strong>Okaj</strong> 憑藉著生疏的全端技術並由Google Gemini 輔助，連滾帶爬地開發出第一版數學無法黨網站。
          </p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">02</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">第二版網站</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            由於第一版網站內部程式混亂、資料儲存效率低。2026年寒假已被黨中央升格為「沒有職位」
            <strong>Okaj</strong>，開始著手基於舊網站架構、大型語言模型輔助開發出了第二版網站。
          </p>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mt-4">
            雖然第二版網站解決了大部分程式碼混亂及資料儲存問題，但對於一次處理大量資料效率依然偏低，再者，網站功能與主流社群軟體高度疊合，未能成功吸引用戶。
          </p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">03</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">第三版網站（此網站）</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            為了吸引更多用戶，第三版網站捨棄帶有政治意味的黨徽，並將資料移往雲端，提高資料儲存效率的同時亦保障資料安全。
          </p>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mt-4">
            開發者 <strong>Okaj</strong> 為了<span className="line-through text-gray-400 dark:text-zinc-600">偷懶</span> 開發效率及品質，已將大部分開發交給 AI Agent。為了做出與主流社群媒體的區隔，增加了甚多獨佔功能（辯論區、以後再說），目標要減少臺灣族群對立、同溫層，並提供一個平台讓民眾討論公共議題。
          </p>
        </section>
      </div>

      <div className="mt-12 text-center">
        <Link
          href="/forum"
          className="inline-flex items-center justify-center min-h-[44px] rounded-full bg-primary px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-secondary focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 dark:focus:ring-offset-black"
        >
          返回論壇首頁
        </Link>
      </div>
    </div>
  );
}
