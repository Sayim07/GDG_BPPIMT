"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown } from "lucide-react";
import faqData from "@/data/faq.json";
import { FoldText } from "@/components/ui/fold-text";

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

export function FAQ({ isCard = false }: { isCard?: boolean } = {}) {
  const faqs = (faqData as FAQItem[]) || [];
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  if (!faqs || faqs.length === 0) {
    return null;
  }

  const toggleFAQ = (index: number) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  const content = (
    <div className="w-full">
      {/* Section Header */}
      <div className={`text-center ${isCard ? "mb-5 sm:mb-7" : "mb-6 sm:mb-10"}`}>
        <span className="inline-block px-3 py-1 rounded-md text-[11px] sm:text-xs font-heading font-semibold uppercase tracking-widest bg-[#673AB7]/10 text-[#5E35B1] dark:text-[#B39DDB] border border-[#673AB7]/25">
          Information
        </span>
        <h2 className={`font-heading font-bold text-text-primary tracking-tight mt-3 ${isCard ? "text-2xl sm:text-3xl lg:text-4xl" : "text-2xl sm:text-4xl"}`}>
          <FoldText
            text="Frequently Asked Questions"
            trigger="scroll"
            foldStyle="paper"
            hinge="top"
            hoverRefold={true}
            duration={0.65}
            stagger={0.025}
          />
        </h2>
        <p className="text-xs sm:text-sm text-text-secondary mt-1.5 max-w-xl mx-auto">
          Details on community membership, workshops, and how to get involved
        </p>
      </div>

      {/* Accordion List — light retro style with Google Sans */}
      <div className={`space-y-3 ${isCard ? "sm:space-y-3.5" : "sm:space-y-3.5"}`}>
        {faqs.map((faq, idx) => {
          const isOpen = openIndex === idx;
          const indexLabel = String(idx + 1).padStart(2, "0");

          return (
            <div
              key={faq.id || idx}
              className={`rounded-xl overflow-hidden transition-all duration-150 border bg-white/85 dark:bg-zinc-900/80 backdrop-blur-[2px] ${
                isOpen
                  ? "border-[#673AB7]/50 shadow-[3px_3px_0px_0px_rgba(103,58,183,0.22)] dark:shadow-[3px_3px_0px_0px_rgba(167,139,250,0.18)]"
                  : "border-slate-900/15 dark:border-zinc-700/80 shadow-[2px_2px_0px_0px_rgba(103,58,183,0.12)] dark:shadow-[2px_2px_0px_0px_rgba(167,139,250,0.1)] hover:border-[#673AB7]/40 hover:shadow-[3px_3px_0px_0px_rgba(103,58,183,0.18)]"
              }`}
            >
              <button
                onClick={() => toggleFAQ(idx)}
                className={`w-full px-4 sm:px-6 ${isCard ? "py-4 sm:py-4.5" : "py-4 sm:py-5"} flex items-center justify-between text-left gap-3 sm:gap-4 cursor-pointer`}
                aria-expanded={isOpen}
              >
                <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                  <span className="flex-shrink-0 text-xs sm:text-sm font-heading font-semibold text-[#673AB7] dark:text-[#B39DDB] opacity-80">
                    {indexLabel}
                  </span>
                  <span className={`font-heading font-bold text-text-primary tracking-tight ${isCard ? "text-sm sm:text-base" : "text-sm sm:text-lg"}`}>
                    {faq.question}
                  </span>
                </div>
                <div
                  className={`flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center border transition-all duration-200 ${
                    isOpen
                      ? "bg-[#673AB7] text-white border-[#673AB7] rotate-180"
                      : "bg-[#673AB7]/10 text-[#673AB7] dark:text-[#B39DDB] border-[#673AB7]/20"
                  }`}
                >
                  <ChevronDown className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </button>

              <AnimatePresence initial={false}>
                {isOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                  >
                    <div className="px-4 sm:px-6 pb-4 sm:pb-5 pt-2.5 text-xs sm:text-base text-text-secondary leading-relaxed border-t border-slate-900/10 dark:border-zinc-800">
                      {faq.answer}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
    </div>
  );

  if (isCard) {
    return <div className="p-5 sm:p-10 sm:pb-20 min-h-[600px] sm:min-h-[660px] flex flex-col justify-start">{content}</div>;
  }

  return (
    <section id="faq" className="w-full py-6 sm:py-10 px-4 sm:px-6 lg:px-8 transition-colors">
      <div className="max-w-4xl mx-auto">{content}</div>
    </section>
  );
}