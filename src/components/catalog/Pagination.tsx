"use client";

import { createUrl } from "@/utils/helper";
import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { usePathname, useSearchParams, useRouter } from "next/navigation";

const focusClass = "focus-visible:outline-2 focus-visible:outline-sf-focus focus-visible:outline-offset-2";

export default function Pagination({
  itemsPerPage,
  itemsTotal,
  currentPage,
  nextCursor,
  prevCursor,
  lastPage,
  className,
}: {
  itemsPerPage: number;
  itemsTotal: number;
  currentPage: number;
  nextCursor?: string;
  prevCursor?: string;
  lastPage?: number;
  className?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const currentParams = useSearchParams();

  const pageCount = lastPage ?? Math.ceil(itemsTotal / itemsPerPage);
  if (pageCount <= 1) return null;

  const handlePageClick = (page: number) => {
    if (page < 0 || page >= pageCount) return;

    const params = new URLSearchParams(currentParams.toString());

    params.set("page", String(page + 1));

    if (page === currentPage + 1 && nextCursor) {
      params.set("cursor", nextCursor);
      params.delete("before");
    } else if (page === currentPage - 1 && prevCursor) {
      params.set("before", prevCursor);
      params.delete("cursor");
    } else {
      params.delete("cursor");
      params.delete("before");
    }

    const newUrl = createUrl(pathname, params);
    router.replace(newUrl);
  };

  const renderDots = () => {
    const dots = [];
    const maxVisiblePages = 5;

    if (pageCount <= maxVisiblePages) {
      for (let i = 0; i < pageCount; i++) {
        dots.push(renderPageButton(i));
      }
    } else {
      const halfMax = Math.floor(maxVisiblePages / 2);
      const start = Math.max(0, currentPage - halfMax);
      const end = Math.min(pageCount, start + maxVisiblePages);

      if (start > 0) {
        dots.push(renderPageButton(0));
        if (start > 1) {
          dots.push(
            <li key="dot-start" className="pagination-dot hidden lg:list-item">...</li>
          );
        }
      }

      for (let i = start; i < end; i++) {
        dots.push(renderPageButton(i));
      }

      if (end < pageCount) {
        if (end < pageCount - 1) {
          dots.push(
            <li key="dot-end" className="pagination-dot hidden lg:list-item">...</li>
          );
        }
        dots.push(renderPageButton(pageCount - 1));
      }
    }

    return dots;
  };

  const renderPageButton = (pageIndex: number) => (
    <li
      key={pageIndex}
      className="hidden rounded-sm cursor-pointer lg:list-item"
    >
      <button
        className={`
          flex h-11 w-11 items-center justify-center text-lg rounded-sm duration-300 cursor-pointer
          ${pageIndex === currentPage
            ? "border !border-gray-300 dark:border-gray-700"
            : "text-gray-500 dark:!text-gray-400 hover:border-gray-500 dark:hover:border-gray-700"
          } ${focusClass}
        `}
        type="button"
        onClick={() => handlePageClick(pageIndex)}
        aria-label={`Ir a la página ${pageIndex + 1}`}
        aria-current={pageIndex === currentPage}
      >
        {pageIndex + 1}
      </button>
    </li>
  );

  return (
    <ul
      className={clsx("mx-auto flex h-11 justify-center gap-x-2 text-base", className)}
      role="navigation"
      aria-label="Paginación"
    >
      <li
        key="prev"
        className={clsx(
          "cursor-pointer rounded-lg hover:text-gray-700",
          currentPage > 0 ? "block cursor-pointer" : ""
        )}
      >
        <button
          className={clsx(
            "ml-0 flex h-11 w-11 items-center justify-center leading-tight",
            currentPage > 0 ? "cursor-pointer" : "cursor-not-allowed",
            focusClass
          )}
          type="button"
          onClick={() => handlePageClick(currentPage - 1)}
          aria-label="Página anterior"
          disabled={currentPage <= 0}
        >
          <ChevronLeftIcon className="h-5" />
        </button>
      </li>

      <li className="flex items-center whitespace-nowrap text-sf-content lg:hidden" aria-live="polite" aria-atomic="true">
        Página {currentPage + 1} de {pageCount}
      </li>
      {renderDots()}

      <li
        key="next"
        className={clsx(
          "rounded-lg hover:text-gray-700",
          currentPage < pageCount - 1 ? "block cursor-pointer" : ""
        )}
      >
        <button
          className={clsx(
            "ml-0 flex h-11 w-11 items-center justify-center leading-tight",
            currentPage < pageCount - 1 ? "cursor-pointer" : "cursor-not-allowed",
            focusClass
          )}
          type="button"
          onClick={() => handlePageClick(currentPage + 1)}
          aria-label="Página siguiente"
          disabled={currentPage >= pageCount - 1}
        >
          <ChevronRightIcon className="h-5" />
        </button>
      </li>
    </ul>
  );
}
