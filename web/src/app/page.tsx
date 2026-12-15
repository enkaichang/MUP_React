import Link from 'next/link';

const people = [
  { emoji: '🍍', name: '鳳梨', username: 'Johnson', desc: '唉呦~\n是不是想認識我？' },
  { emoji: '🥔', name: '馬鈴薯', username: 'Chester', desc: '事出必有因\n若非其無因' },
  { emoji: '🗑️', name: '垃圾桶', username: 'Xuan', desc: '-' },
  { emoji: '🐻‍❄️', name: '北極熊', username: 'Charlie', desc: '-' },
  { emoji: '🚨', name: '逃生出口的指示燈', username: 'Okaj', desc: '昂首觀螢幕\n項為之強' },
  { emoji: '😷', name: '自動落下的氧氣面罩', username: 'Alexander', desc: '我喜歡左邊那個' },
];

const avatarZClasses = ['z-[3]', 'z-[2]', 'z-[1]'];
const avatarDelayClasses = ['delay-0', 'delay-75', 'delay-150'];

export default function Home() {
  return (
    <div className="w-full selection:bg-primary selection:text-white overflow-x-clip relative">
      {/* Global Vignette Background */}
      
      {/* Hero Section */}
      <header className="relative min-h-[calc(100dvh-73px)] w-full flex flex-col justify-between px-6 md:px-12 py-8 md:py-12">
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,_var(--color-primary)_0%,_transparent_60%)] opacity-10 dark:opacity-20"></div>
        </div>

        <div className="relative z-10 w-full flex-1 flex flex-col items-center justify-center py-8 gap-8">
          <h1 className="font-bold text-foreground text-center text-4xl sm:text-5xl md:text-7xl lg:text-[7vw] leading-[1.1] tracking-tighter w-full max-w-6xl font-display">
            以最簡潔的語言<br />描繪最<span className="text-primary italic pr-2">複雜</span>的世界
          </h1>
          <div className="flex flex-wrap items-center justify-center gap-3 sm:gap-4">
            <Link
              href="/forum"
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-full bg-primary text-white dark:text-slate-950 font-bold text-sm sm:text-base hover:bg-secondary transition-colors shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              進入公共論壇
            </Link>
            <Link
              href="/debate"
              className="min-h-[44px] inline-flex items-center justify-center px-6 py-3 rounded-full border border-gray-300 dark:border-gray-700 bg-background/80 text-foreground font-bold text-sm sm:text-base hover:border-primary hover:text-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              前往線上辯論
            </Link>
            <Link
              href="/benefits"
              className="min-h-[44px] inline-flex items-center justify-center px-5 py-3 rounded-full text-muted-foreground hover:text-foreground font-semibold text-sm sm:text-base underline-offset-4 hover:underline transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
              了解黨員福利
            </Link>
          </div>
        </div>

        {/* Bottom UI Overlays */}
        <div className="relative z-10 w-full flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="flex items-center gap-4 sm:gap-5 group min-w-0">
            <div className="flex -space-x-4 shrink-0">
               {people.slice(0, 3).map((p, i) => (
                  <div key={i} className={`w-12 h-12 rounded-full border-2 border-background bg-muted flex items-center justify-center text-2xl ${avatarZClasses[i] || ''} shadow-sm group-hover:scale-105 transition-transform ${avatarDelayClasses[i] || ''}`}>
                    {p.emoji}
                  </div>
               ))}
            </div>
            <p className="text-xs md:text-sm font-medium leading-tight text-muted-foreground group-hover:text-foreground transition-colors max-w-[280px] min-w-0">
              秉持哲學思維及科學嚴謹，在這片土地上共創繁榮的未來。
            </p>
          </div>

          <div className="text-left md:text-right shrink-0">
            <span className="text-foreground font-medium text-[10px] md:text-sm tracking-wider uppercase border-b-2 border-transparent hover:border-primary transition-colors cursor-default pb-1">
              EST. 2025 / TAIPEI, ROC
            </span>
          </div>
        </div>
      </header>

      {/* Vision Section */}
      <section className="py-12 md:py-24 px-6 md:px-12 max-w-7xl mx-auto border-t border-gray-200 dark:border-gray-800">
        <div className="flex items-center justify-between mb-8 md:mb-10">
          <div className="flex items-center gap-3">
             <div className="w-2 h-2 rounded-full bg-primary animate-pulse"></div>
             <span className="text-[10px] font-bold tracking-[0.3em] text-muted-foreground uppercase">/ 我們的願景</span>
          </div>
        </div>

        <h2 className="text-3xl sm:text-4xl md:text-6xl font-medium leading-[1.1] tracking-tight text-foreground max-w-4xl mb-10 md:mb-20 font-display">
          激發多元對話，打造具備 <span className="text-muted-foreground">公平與參與</span> 的新時代。
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
          {/* Vision Card 1 */}
          <div className="md:col-span-7 bg-background dark:bg-[#111111] shadow-md hover:shadow-2xl hover:-translate-y-2 border border-gray-200 dark:border-gray-800 rounded-[2rem] md:rounded-[2.5rem] p-8 md:p-10 min-h-[280px] md:min-h-[440px] flex flex-col justify-between relative overflow-hidden group transition-all duration-500">
            <div className="absolute top-6 right-6 md:top-10 md:right-10 bg-background text-[10px] font-bold px-4 py-2 rounded-full uppercase tracking-widest text-primary border border-gray-200 dark:border-gray-700">
              01
            </div>
            
            <div className="mt-auto pt-12">
              <h3 className="text-3xl sm:text-4xl md:text-6xl font-semibold tracking-tighter mb-4 text-foreground font-display">
                暢所欲言
              </h3>
              <p className="text-base sm:text-lg md:text-xl text-muted-foreground max-w-md leading-relaxed group-hover:text-foreground transition-colors">
                鼓勵黨員間任何形式的討論、發表不同意見，在不同價值觀中凝聚社會共識。
              </p>
            </div>
          </div>

          <div className="md:col-span-5 grid grid-rows-2 gap-6">
            {/* Vision Card 2 */}
            <div className="bg-background dark:bg-[#111111] shadow-md hover:shadow-2xl hover:-translate-y-2 border border-gray-200 dark:border-gray-800 rounded-[2rem] md:rounded-[2.5rem] p-6 md:p-8 min-h-[200px] flex flex-col justify-between relative overflow-hidden group transition-all duration-500">
               <div className="absolute top-6 right-6 bg-background text-[10px] font-bold px-4 py-2 rounded-full uppercase tracking-widest text-primary border border-gray-200 dark:border-gray-700">
                 02
               </div>
               <div className="mt-auto pt-12">
                 <h3 className="text-3xl font-semibold tracking-tighter mb-2 text-foreground font-display">
                   公平機會
                 </h3>
                 <p className="text-muted-foreground text-sm leading-relaxed group-hover:text-foreground transition-colors">
                   不因為黨員的宗教、種族、階級、立場而有差別待遇。
                 </p>
               </div>
            </div>
            {/* Vision Card 3 */}
            <div className="bg-primary text-white dark:text-slate-950 rounded-[2rem] md:rounded-[2.5rem] p-6 md:p-8 min-h-[200px] flex flex-col justify-between relative overflow-hidden group shadow-lg hover:shadow-2xl hover:-translate-y-2 transition-all duration-500">
               <div className="absolute top-6 right-6 bg-white/20 dark:bg-slate-950/15 text-[10px] font-bold px-4 py-2 rounded-full uppercase tracking-widest border border-white/30 dark:border-slate-950/25">
                 03
               </div>
               <div className="absolute inset-0 bg-white/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500"></div>
               <div className="mt-auto pt-12 relative z-10">
                 <h3 className="text-3xl font-semibold tracking-tighter mb-2 font-display">
                   公共參與
                 </h3>
                 <p className="text-white/85 dark:text-slate-900/80 text-sm leading-relaxed group-hover:text-white dark:group-hover:text-slate-950 transition-colors">
                   積極參與社會事件討論，將繁雜的公共議題簡化，使每一位公民均能參與。
                 </p>
               </div>
            </div>
          </div>
        </div>
      </section>

      {/* People Section */}
      <section className="py-12 md:py-24 px-6 md:px-12 max-w-7xl mx-auto border-t border-gray-200 dark:border-gray-800 mb-10 md:mb-20">
        <div className="flex justify-between items-end mb-10 md:mb-16 border-b border-gray-200 dark:border-gray-800 pb-6 md:pb-8">
          <h2 className="text-xs font-bold tracking-[0.4em] uppercase text-primary">核心成員</h2>
          <span className="hidden md:block text-muted-foreground text-xs font-medium uppercase tracking-widest">
            數學無法黨
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-12 md:gap-y-24">
          {people.map((person, index) => (
            <article key={index} className={index % 2 !== 0 ? 'md:mt-24' : ''}>
              <div className="aspect-[4/3] overflow-hidden bg-background dark:bg-[#111111] shadow-md rounded-3xl flex items-center justify-center border border-gray-100 dark:border-gray-800">
                <div className="text-[8rem] opacity-90 drop-shadow-xl">
                  {person.emoji}
                </div>
              </div>
              <div className="mt-6 md:mt-8">
                <div className="min-w-0 flex-1">
                  <h3 className="text-3xl font-bold tracking-tight mb-2 font-display break-words">
                    {person.username}
                  </h3>
                  <p className="text-muted-foreground text-[10px] font-bold uppercase tracking-[0.2em] mb-4">
                    {person.name}
                  </p>
                  <p className="text-sm text-foreground/70 whitespace-pre-line leading-relaxed break-words">
                    {person.desc}
                  </p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

    </div>
  );
}
