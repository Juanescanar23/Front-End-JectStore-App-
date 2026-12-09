"use client";

import { useScrollToTop } from "@/utils/hooks/useScrollTo";

export const ProductPageSkeleton = () => {
  useScrollToTop();

  return (
    <div className="min-h-screen py-8">
      <div className="container mx-auto">
        <ProductDetailSkeleton />
        <RelatedProductSkeleton />
      </div>
    </div>
  );
};

export const ProductDetailSkeleton = () => (
  <div className="grid min-w-0 gap-4 lg:grid-cols-2 lg:gap-8">
    <ProductGallerySkeleton />
    <ProductInfoSkeleton />
  </div>
);

export const ProductGallerySkeleton = () => (
  <div
    className="w-full max-h-[738px] animate-pulse rounded-2xl bg-neutral-100 dark:bg-neutral-900"
    style={{ aspectRatio: "380/316" }}
  />
);

export const ProductInfoSkeleton = () => (
    <div className="flex w-full min-w-0 flex-col space-y-6">
      <div className="h-12 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
      <div className="h-12 w-1/2 animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
      <div className="flex justify-between">
        <div className="h-6 w-1/3 animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />

        <div className="h-6 w-1/3 animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
      </div>
      <hr className="text-neutral-100 dark:text-neutral-900" />

      <div className="space-y-4">
        <div className="h-6 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-4 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-6 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-4 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-4 w-2/3 animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
      </div>
      <div className="flex flex-wrap gap-3 sm:gap-6">
        <div className="h-10 w-24 animate-pulse rounded-full bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-10 w-24 animate-pulse rounded-full bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-10 w-24 animate-pulse rounded-full bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-10 w-24 animate-pulse rounded-full bg-neutral-100 dark:bg-neutral-900" />
      </div>
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:gap-6">
        <div className="h-12 w-full animate-pulse sm:w-32 rounded-full bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-12 w-full animate-pulse sm:w-48 rounded-xl bg-neutral-100 dark:bg-neutral-900" />
      </div>

      <hr className="text-neutral-100 dark:text-neutral-900" />

      <div className="space-y-4">
        <div className="h-10 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-10 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
        <div className="h-10 w-full animate-pulse rounded-md bg-neutral-100 dark:bg-neutral-900" />
      </div>
    </div>
);

export const RelatedProductSkeleton = () => {
  return (
    <div className="mt-20">
      <div className="flex flex-col">
        <div className="h-12 w-1/3 animate-pulse rounded-md bg-neutral-100 text-2xl font-semibold text-white dark:bg-neutral-900" />
        <div className="mt-4 h-6 w-1/2 animate-pulse rounded-md bg-neutral-100 text-2xl font-semibold text-white dark:bg-neutral-900" />
        <div className="mt-1 h-6 w-1/6 animate-pulse rounded-md bg-neutral-100 text-2xl font-semibold text-white dark:bg-neutral-900" />
      </div>

      <div className="mt-10 grid grid-flow-row grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {Array(4)
          .fill(0)
          .map((_, index) => {
            return (
              <div key={index} className="animate-pulse">
                <div className="max-w-92.5 aspect-square w-full rounded-lg bg-neutral-100 dark:bg-neutral-900" />
                <div className="mt-4 h-6 w-3/4 rounded-md bg-neutral-100 dark:bg-neutral-900" />
                <div className="mt-2 h-4 w-1/2 rounded-md bg-neutral-100 dark:bg-neutral-900" />
              </div>
            );
          })}
      </div>
    </div>
  );
};
