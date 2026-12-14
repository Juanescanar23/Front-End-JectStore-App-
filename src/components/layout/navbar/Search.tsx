"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { createUrl } from "@/utils/helper";
import { ArrowLeftIcon } from "@heroicons/react/24/outline";
import { useMediaQuery } from "@utils/hooks/useMediaQueryHook";

export default function Search({
  search = false,
  setSearch,
  onClose,
}: {
  search: boolean;
  setSearch?: (value: boolean) => void;
  onClose?: () => void;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [isPending, startTransition] = useTransition();

  const inputRef = useRef<HTMLInputElement>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pendingHref = useRef<string | null>(null);

  const [searchValue, setSearchValue] = useState(
    searchParams?.get("q") || ""
  );

  useEffect(() => {
    if (!isPending) pendingHref.current = null;
  }, [isPending]);

  useEffect(() => () => clearTimeout(searchTimer.current), []);

  useEffect(() => {
    if (search && inputRef.current) {
      const input = inputRef.current;
      input.focus();
      const len = input.value.length;
      input.setSelectionRange(len, len);
    }
  }, [search]);

  const navigateToSearch = (value: string) => {
    if (!value) return;

    const newParams = new URLSearchParams(searchParams.toString());
    if (value.trim() === "") {
      newParams.delete("q");
    } else {
      newParams.set("q", value);
    }

    const href = createUrl("/search", newParams);
    if (href === pendingHref.current) return;
    if (!pendingHref.current && href === createUrl(pathname, searchParams)) return;

    pendingHref.current = href;
    startTransition(() => router.push(href));
  };

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { value } = event.target;
    setSearchValue(value);
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => navigateToSearch(value), 400);
  };

  const handleSubmit = () => {
    clearTimeout(searchTimer.current);
    if (!searchValue) return;

    navigateToSearch(searchValue);
    onClose?.();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      handleSubmit();
    }
  };
  const isDesktop = useMediaQuery("(min-width: 1024px)");

  return (
  <div className={`${isDesktop ? "max-w-[550px]" : ""} relative w-full mx-auto xl:min-w-[516px] outline-none hover:outline-none`}>
      {setSearch && (
        <button
          onClick={() => setSearch(!search)}
          type="button"
          className="absolute bottom-0 left-1 top-0 flex w-9 cursor-pointer items-center justify-center border-r border-neutral-200 dark:border-neutral-700 md:hidden"
        >
          <ArrowLeftIcon className="size-5 stroke-neutral-500" />
        </button>
      )}

      <input
        ref={inputRef}
        value={searchValue}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        className="input w-full rounded-lg border border-neutral-200 bg-white py-2 pl-3 pr-10 text-sm text-black outline-none placeholder:text-neutral-500 focus:ring-2 focus:ring-neutral-300 dark:border-neutral-800 dark:bg-transparent dark:text-white dark:placeholder:text-neutral-400 md:pl-4"
        name="search"
        placeholder="Buscar productos..."
        type="text"
      />

      <div
        onClick={handleSubmit}
        className="absolute bottom-0 right-1 top-0 flex w-9 cursor-pointer items-center justify-center border-l border-neutral-200 dark:border-neutral-700 md:border-0"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          className="size-5 stroke-neutral-500 dark:stroke-white md:stroke-black"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
          ></path>
        </svg>
      </div>
    </div>
  );
}
