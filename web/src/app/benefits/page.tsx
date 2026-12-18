import Link from 'next/link';
import { Check, MessageSquare, Scale } from 'lucide-react';

export const metadata = {
  title: '成為數友 | 會員專屬進階功能 - 數學無法黨',
  description:
    '數學無法黨會員進階功能說明，免費註冊帳號即可享有留言回覆、表達支持與反對立場、參與文章投票與民調及進行配對辯論等功能。',
};

const benefits = [
  {
    number: '01',
    title: '留言與互動討論',
    description:
      '登入後可在各文章下方發表回覆與討論，對其他人的留言進行「支持」或「反對」表態，並可為心儀的文章點擊愛心。',
    points: [
      '文章下方發表回覆與留言',
      '「支持 / 反對」表態功能',
      '點擊文章愛心',
    ],
    icon: MessageSquare,
    spanClass: 'md:col-span-7',
    featured: false,
  },
  {
    number: '02',
    title: '辯論大廳與 AI 裁判',
    description:
      '加入辯論配對，與持相反立場的數友進行線上辯論，賽後由 AI 裁判給予評分。',
    points: [
      '自訂公開或私密邀請辯論房間',
      '賽後 AI 裁判評分與講評',
    ],
    icon: Scale,
    spanClass: 'md:col-span-5',
    featured: true,
  }
];

export default function MemberBenefitsPage() {
  return (
    <div className="w-full selection:bg-primary selection:text-white overflow-x-clip relative">
      {/* Hero Section */}                                                                                                                                                                                                                                                                                                                                                                                                                              

      {/* Benefits Section */}
      <section className="py-12 md:py-24 px-6 md:px-12 max-w-7xl mx-auto border-t border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-between mb-8 md:mb-10">
          <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">
            / 會員權益
          </span>
        </div>

        <h2 className="text-3xl sm:text-4xl md:text-6xl font-medium leading-[1.1] tracking-tight text-foreground max-w-4xl mb-10 md:mb-16 font-display">
          多元互動工具，深化每一次 <span className="text-muted-foreground">公共參與</span>。
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {benefits.map((item) => {
            const Icon = item.icon;
            return (
              <article
                key={item.number}
                className={`${item.spanClass} ${
                  item.featured
                    ? 'bg-primary text-white dark:text-slate-950 shadow-lg'
                    : 'bg-background dark:bg-[#111111] border border-gray-200 dark:border-gray-800 shadow-md'
                } hover:shadow-2xl hover:-translate-y-2 rounded-[2rem] md:rounded-[2.5rem] p-8 md:p-10 flex flex-col justify-between relative overflow-hidden group transition-all duration-500`}
              >
                {item.featured && (
                  <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                )}

                <div
                  className={`absolute top-6 right-6 md:top-10 md:right-10 text-[10px] font-bold px-4 py-2 rounded-full uppercase tracking-widest ${
                    item.featured
                      ? 'bg-white/20 dark:bg-slate-950/15 border border-white/30 dark:border-slate-950/25'
                      : 'bg-background text-primary border border-gray-200 dark:border-gray-700'
                  }`}
                >
                  {item.number}
                </div>

                <div className="relative z-10 flex flex-col h-full justify-between gap-8">
                  <div
                    className={`w-12 h-12 rounded-2xl flex items-center justify-center ${
                      item.featured
                        ? 'bg-white/20 dark:bg-slate-950/15 text-white dark:text-slate-950 border border-white/25 dark:border-slate-950/20'
                        : 'bg-muted text-primary border border-gray-200 dark:border-gray-800'
                    }`}
                  >
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div>
                    <h3
                      className={`text-2xl sm:text-3xl md:text-4xl font-semibold tracking-tighter mb-3 font-display ${
                        item.featured ? '' : 'text-foreground'
                      }`}
                    >
                      {item.title}
                    </h3>
                    <p
                      className={`text-sm sm:text-base leading-relaxed mb-6 transition-colors ${
                        item.featured
                          ? 'text-white/85 dark:text-slate-900/80 group-hover:text-white dark:group-hover:text-slate-950'
                          : 'text-muted-foreground group-hover:text-foreground'
                      }`}
                    >
                      {item.description}
                    </p>
                    <ul
                      className={`space-y-3 text-sm pt-5 border-t ${
                        item.featured
                          ? 'border-white/20 dark:border-slate-950/20 text-white/95 dark:text-slate-950/90'
                          : 'border-gray-200 dark:border-gray-800 text-foreground/80'
                      }`}
                    >
                      {item.points.map((point) => (
                        <li key={point} className="flex items-start gap-3">
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-full shrink-0 flex items-center justify-center ${
                              item.featured
                                ? 'bg-white/20 dark:bg-slate-950/15 text-white dark:text-slate-950'
                                : 'bg-primary/10 text-primary'
                            }`}
                          >
                            <Check className="w-3 h-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                          <span>{point}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* CTA Section */}
      <section className="py-12 md:py-24 px-6 md:px-12 max-w-7xl mx-auto border-t border-gray-200 dark:border-gray-800 mb-10 md:mb-20">
        <div className="relative overflow-hidden rounded-[2rem] md:rounded-[2.5rem] bg-primary text-white dark:text-slate-950 p-8 sm:p-12 md:p-16 shadow-lg text-center">
          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center gap-6">
            <span className="bg-white/20 dark:bg-slate-950/15 text-[10px] font-bold px-4 py-2 rounded-full uppercase tracking-[0.25em] border border-white/30 dark:border-slate-950/25">
              / 立即加入
            </span>
            <h2 className="text-3xl sm:text-4xl md:text-5xl font-semibold tracking-tight leading-[1.15] font-display">
              準備好加入數學無法黨了嗎？
            </h2>
            <p className="text-white/85 dark:text-slate-900/80 text-sm sm:text-base md:text-lg leading-relaxed max-w-xl">
              只需免費建立帳號，即可享受完整的互動留言、文章投票與民調及辯論配對功能。
            </p>
            <div className="flex flex-col sm:flex-row justify-center items-center gap-3 sm:gap-4 pt-2 w-full sm:w-auto">
              <Link
                href="/login"
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center px-8 py-3.5 rounded-full bg-white dark:bg-slate-950 text-primary dark:text-white font-bold text-sm sm:text-base hover:bg-white/90 dark:hover:bg-slate-900 transition-colors shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white dark:focus-visible:ring-slate-950 focus-visible:ring-offset-2 focus-visible:ring-offset-primary"
              >
                前往登入 / 建立帳號
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
