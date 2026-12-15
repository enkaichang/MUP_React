import Link from 'next/link';

export const metadata = {
  title: '隱私權聲明 | 數學無法黨',
  description: '數學無法黨隱私權聲明，說明我們如何蒐集、使用、保存與保護您的資訊。',
};

export default function PrivacyPolicyPage() {
  return (
    <div className="max-w-4xl mx-auto px-6 md:px-12 pt-8 md:pt-16 pb-12">
      {/* 標題區 */}
      <div className="mb-10">
        <h1 className="text-gray-900 dark:text-white text-4xl md:text-6xl font-black mb-4">
          隱私權聲明
        </h1>
        <p className="text-gray-500 dark:text-gray-400 text-sm md:text-base tracking-wider">
          PRIVACY POLICY / 數學無法黨
        </p>
        <p className="text-gray-400 dark:text-zinc-500 text-sm mt-4">
          最後更新日期：2026 年 8 月 3 日
        </p>
      </div>

      {/* 前言 */}
      <div className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-5 sm:p-8 rounded-3xl mb-8 shadow-sm">
        <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
          歡迎來到「數學無法黨」（以下簡稱「本黨」、「我們」或「本站」）。我們重視您的隱私，並致力於保護您在使用本站各項服務時所產生的個人資料。本隱私權聲明說明我們如何蒐集、使用、保存與保護您的資訊，以及您所擁有的相關權利。
        </p>
        <p className="text-gray-600 dark:text-gray-300 leading-relaxed mt-4">
          當您使用本站服務，即表示您已閱讀、理解並同意本聲明之所有內容。若您不同意本聲明，請勿使用本站服務。
        </p>
      </div>

      {/* 各章節 */}
      <div className="space-y-6">
        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">01</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">我們蒐集的資料</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">為提供完整的論壇與辯論功能，我們會在您註冊及使用服務時蒐集以下資料：</p>
          <ul className="list-disc list-inside text-gray-600 dark:text-gray-300 leading-relaxed mt-3 space-y-2">
            <li><span className="font-semibold text-gray-900 dark:text-white">帳號資料：</span>您註冊時提供的使用者名稱、電子郵件信箱與密碼（以加密形式儲存）。</li>
            <li><span className="font-semibold text-gray-900 dark:text-white">個人檔案：</span>您自行填寫的暱稱、頭像、自我介紹等公開資訊。</li>
            <li><span className="font-semibold text-gray-900 dark:text-white">發表與互動紀錄：</span>您發布的文章、留言、留言支持/反對反應、文章按讚、投票紀錄（這些互動與投票將與您的帳號關聯）與辯論發言紀錄。</li>
          </ul>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">02</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">資料的使用方式</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">我們基於以下目的使用您的資料：</p>
          <ul className="list-disc list-inside text-gray-600 dark:text-gray-300 leading-relaxed mt-3 space-y-2">
            <li>建立並維護您的帳號，提供登入與身分驗證。</li>
            <li>呈現您在論壇中的發表內容與互動紀錄。</li>
            <li>發送帳號驗證、密碼重設及重要通知信件。</li>
            <li>維護站內安全、防止濫用與處理違規行為。</li>
            <li>分析使用趨勢，以改善本站功能與使用者體驗。</li>
          </ul>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">03</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">資料的分享對象</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">我們<span className="font-semibold text-gray-900 dark:text-white">不會出售</span>您的個人資料。除下列情形外，我們不會將您的資料提供給第三方：</p>
          <ul className="list-disc list-inside text-gray-600 dark:text-gray-300 leading-relaxed mt-3 space-y-2">
            <li>經您明確同意或主動公開之資訊。</li>
            <li>為提供服務所必需的技術供應商（如郵件發送、主機託管服務）。</li>
            <li>依法令要求或為保護本站與使用者權益而須揭露時。</li>
          </ul>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">04</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">本機儲存與登入狀態</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            本站未使用任何第三方分析或廣告追蹤 Cookie，亦不會跨站追蹤您。為維持您的登入狀態，本站使用第一方功能性 Cookie（Session Cookie）來維持您的登入狀態，此 Cookie 僅用於身分驗證，您可清除瀏覽器 Cookie 以登出。此外，我們會將您的深色／淺色主題偏好儲存於您瀏覽器的本機儲存空間（localStorage），以提升您的瀏覽體驗。
          </p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">05</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">資料的保存與安全</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            我們採用合理之技術與管理措施保護您的個人資料，包含密碼加密儲存與傳輸加密。您的資料將保存至帳號刪除或不再需要為止。儘管我們盡力保護，網際網路傳輸無法保證絕對安全，請妥善保管您的帳號密碼。
          </p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">06</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">您的權利</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">依據相關個人資料保護法令，您對自身資料享有下列權利：</p>
          <ul className="list-disc list-inside text-gray-600 dark:text-gray-300 leading-relaxed mt-3 space-y-2">
            <li>查詢、閱覽及複製您的個人資料。</li>
            <li>補充、更正不準確之資料。</li>
            <li>請求停止蒐集、處理或利用您的資料。</li>
            <li>刪除帳號並要求清除您的個人資料。</li>
          </ul>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed mt-4">如欲行使上述權利，請透過本站聯絡管道提出申請。</p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">07</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">AI 服務與第三方處理</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">本站提供 AI 辯論評分與 AI 論壇留言總結服務：</p>
          <ul className="list-disc list-inside text-gray-600 dark:text-gray-300 leading-relaxed mt-3 space-y-2">
            <li><span className="font-semibold text-gray-900 dark:text-white">辯論評分：</span>本站會將您在辯論系統中的發言儲存於雲端資料庫，並於辯論結束後將發言內容送交大語言模型進行分析與評分，評分結果亦會儲存於雲端。</li>
            <li><span className="font-semibold text-gray-900 dark:text-white">留言總結：</span>本站會定期將文章標題、內容，以及留言區的所有回覆內容（包含留言者的使用者名稱及發言文字）送交大語言模型處理，以自動生成論點分析與摘要。</li>
            <li><span className="font-semibold text-gray-900 dark:text-white">第三方 API 處理：</span>上述功能所使用的大語言模型為 Google Gemini API 所提供的模型（目前為 Gemini 4 Hydrogen、Gemini 3.8 Flash、Gemini 3.5 Flash-Lite），您的相關資料（發言內容、留言及帳號名稱）將會傳輸給 Google 處理，請知悉。</li>
          </ul>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">08</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">聲明之變更</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            我們可能不定期更新本隱私權聲明。任何重大變更將於本站公告或以其他適當方式通知。建議您定期查閱本頁面以掌握最新內容。
          </p>
        </section>

        <section className="bg-white dark:bg-zinc-900 border border-gray-100 dark:border-zinc-800 p-6 md:p-8 rounded-3xl shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-baseline gap-3 mb-4">
            <span className="text-blue-600 dark:text-blue-400 font-bold opacity-60 text-xl">09</span>
            <h2 className="text-2xl md:text-3xl text-gray-900 dark:text-white font-bold">聯絡我們</h2>
          </div>
          <p className="text-gray-600 dark:text-gray-300 leading-relaxed">
            若您對本隱私權聲明有任何疑問或請求，歡迎透過本站提供的聯絡方式與我們聯繫。我們將於合理期間內回覆並協助處理。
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
