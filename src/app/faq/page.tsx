import type { Metadata } from "next";
import { FAQ } from "@/components/sections/faq";
import { GridBackground } from "@/components/ui/grid-background";
import faqData from "@/data/faq.json";

export const metadata: Metadata = {
  title: "Frequently Asked Questions | GDG on Campus BPPIMT",
  description:
    "Find answers to frequently asked questions about Google Developer Groups on Campus BPPIMT, including memberships, workshops, certificates, and community activities.",
  alternates: {
    canonical: "/faq",
  },
  openGraph: {
    title: "Frequently Asked Questions | GDG on Campus BPPIMT",
    description:
      "Find answers to frequently asked questions about Google Developer Groups on Campus BPPIMT, including memberships, workshops, certificates, and community activities.",
    url: "https://gdgbppimt.vercel.app/faq",
    type: "website",
    images: ["/images/gdg-logo-square.png"],
  },
};

interface FAQItem {
  id: string;
  question: string;
  answer: string;
}

const faqSchema = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "BreadcrumbList",
      "itemListElement": [
        {
          "@type": "ListItem",
          "position": 1,
          "name": "Home",
          "item": "https://gdgbppimt.vercel.app",
        },
        {
          "@type": "ListItem",
          "position": 2,
          "name": "FAQ",
          "item": "https://gdgbppimt.vercel.app/faq",
        },
      ],
    },
    {
      "@type": "FAQPage",
      "mainEntity": (faqData as FAQItem[]).map((faq) => ({
        "@type": "Question",
        "name": faq.question,
        "acceptedAnswer": {
          "@type": "Answer",
          "text": faq.answer,
        },
      })),
    },
  ],
};

export default function FAQPage() {
  return (
    <div className="relative w-full min-h-screen py-8 sm:py-14 bg-[#F3EFFB] dark:bg-[#110e1a] text-slate-900 dark:text-zinc-100 transition-colors overflow-hidden">
      {/* Schema.org FAQPage structured data for Google Search SEO */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      {/* Dynamic Grid Background — gdg-violet: ultra-subtle, more transparent than all other variants */}
      <GridBackground variant="gdg-violet" />

      {/* Foreground Content Layer */}
      <div className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Main Standalone FAQ Section */}
        <FAQ isCard={false} />
      </div>
    </div>
  );
}
