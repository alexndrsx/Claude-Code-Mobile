"use client";

import { useRouter } from "next/navigation";
import { ChevronLeftIcon } from "./ui/Icons";

export function PageHeader({
  title,
  back = false,
  action,
}: {
  title: string;
  back?: boolean;
  action?: React.ReactNode;
}) {
  const router = useRouter();
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-border-base bg-background/85 px-4 py-3 backdrop-blur-xl">
      {back && (
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="-ml-2 flex h-10 w-10 items-center justify-center rounded-full text-muted active:bg-surface-2"
        >
          <ChevronLeftIcon size={22} />
        </button>
      )}
      <h1 className="display-title flex-1 truncate text-[1.55rem] leading-none">
        {title}
      </h1>
      {action}
    </header>
  );
}
