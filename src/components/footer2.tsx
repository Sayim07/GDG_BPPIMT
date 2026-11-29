export function Footer2() {
    return (
        <footer className="relative w-full overflow-hidden border-t border-zinc-200/80 bg-gradient-to-b from-white via-slate-50 to-slate-200/70 transition-colors duration-300 dark:border-white/10 dark:from-[#0a0a0a] dark:via-[#0a0a0a] dark:to-black">
            <div className="relative mx-auto w-full max-w-[1440px]">
                {/* Full-Height Bottom Building Structure */}
                <div className="pointer-events-none w-full select-none pt-4 sm:pt-8 md:pt-10">
                    <img
                        src="/images/bppimt-campus.png" // src="/images/bppimt-campus-color.png" for color version
                        alt="BPPIMT Campus Outline"
                        className="block h-auto w-full object-contain object-bottom opacity-80 invert dark:opacity-85 dark:invert-0"
                    />
                </div>
            </div>
        </footer>
    );
}