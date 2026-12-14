"use client";

import * as React from "react";
import Image from "next/image";
import { ArrowLeftIcon, ArrowRightIcon } from "@heroicons/react/24/outline";
import { PlayIcon } from "@heroicons/react/24/solid";
import { GridTileImage } from "@/components/theme/ui/grid/Tile";

export default function HeroCarousel({
  images,
  videos = [],
  panelPreview = false,
}: {
  images: { src: string; altText: string }[];
  videos?: { id: string; src: string; mimeType?: string | null; poster: string }[];
  panelPreview?: boolean;
}) {
  const mediaCount = images.length + videos.length;
  const [current, setCurrent] = React.useState(0);
  const activeVideo = videos[current - images.length];
  const prevSlide = () => {
    setCurrent((prev) => (prev === 0 ? mediaCount - 1 : prev - 1));
  };
  const nextSlide = () => {
    setCurrent((prev) => (prev === mediaCount - 1 ? 0 : prev + 1));
  };
  const buttonClassName =
    "flex h-full cursor-pointer items-center justify-center px-6 transition-all ease-in-out hover:scale-110 hover:text-black dark:hover:text-white";
 
  return (
    <>
      <div className="group relative overflow-hidden">
        <div
          className="group relative h-full max-h-[738px] w-full overflow-hidden rounded-2xl"
          style={{ aspectRatio: "380/316" }}
        >
          {activeVideo ? (
            <video
              key={activeVideo.id}
              poster={activeVideo.poster}
              className="h-full w-full object-contain"
              aria-label="Video del producto"
              controls
              playsInline
              preload="none"
            >
              <source src={activeVideo.src} type={activeVideo.mimeType ?? undefined} />
            </video>
          ) : <Image
            fill
            alt={images[current]?.altText as string}
            className="h-full w-full object-cover transition duration-300 ease-in-out group-hover:scale-105"
            priority={true}
            sizes="(min-width: 1024px) 66vw, 100vw"
            src={images[current]?.src as string}
          />}
        </div>

        {mediaCount > 1 && !activeVideo ? (
          <div className="absolute bottom-[5%] flex w-full justify-center">
            <div className="mx-auto flex h-11 items-center rounded-full border border-gray-500/70 bg-gray-500/70 text-white/80 backdrop-blur transition-all duration-300 dark:border-black dark:bg-neutral-900/80">
              <button
                aria-label="Imagen anterior"
                className={buttonClassName}
                onClick={prevSlide}
              >
                <ArrowLeftIcon className="h-5" />
              </button>
              <div className="mx-1 h-6 w-px bg-white/80" />
              <button
                aria-label="Imagen siguiente"
                className={buttonClassName}
                onClick={nextSlide}
              >
                <ArrowRightIcon className="h-5" />
              </button>
            </div>
          </div>
        ) : null}
      </div>

      {mediaCount > 1 || panelPreview ? (
     <ul className="fade-in my-3 flex flex-nowrap gap-2 overflow-x-auto overflow-y-hidden py-1 sm:my-7 lg:mb-0" data-panel-product-thumbnails={panelPreview ? "" : undefined} hidden={panelPreview && mediaCount <= 1}>
  {images.map((image, index) => {
    const isActive = index === current;

    return (
      <li
        key={image.src}
        className="relative aspect-square w-16 md:w-32 flex-shrink-0"
      >
        <button
          className="h-full w-full"
          onClick={() => {
            setCurrent(index);
          }}
        >
          <GridTileImage
            active={isActive}
            alt={image.altText}
            fill
            objectFit="cover"
            src={image.src}
          />
        </button>
      </li>
    );
  })}
  {videos.map((video, index) => {
    const slide = images.length + index;
    return (
      <li key={video.id} className="relative aspect-square w-16 md:w-32 flex-shrink-0">
        <button
          type="button"
          aria-label={videos.length === 1 ? "Ver video del producto" : `Ver video ${index + 1} del producto`}
          aria-pressed={slide === current}
          className="h-full w-full"
          onClick={() => setCurrent(slide)}
        >
          <GridTileImage active={slide === current} alt="" fill objectFit="cover" src={video.poster} />
          <span aria-hidden="true" className="pointer-events-none absolute inset-0 grid place-items-center">
            <span className="grid h-11 w-11 place-items-center rounded-full border border-gray-500/70 bg-gray-500/70 text-white/80 backdrop-blur">
              <PlayIcon className="h-5 w-5" />
            </span>
          </span>
        </button>
      </li>
    );
  })}
</ul>

      ) : null}
    </>
  );
}
