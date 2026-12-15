import { useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Images, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getFacilitySpaceTourImages } from "@/lib/facility-space-tour-images";
import { photoEnhancementFilterClass } from "@/lib/photo-enhancement";
import { getSupabaseClient } from "@/lib/supabase";

export type PublicBookingSpaceOption = {
  id: string;
  branch_name: string;
  space_name: string;
  category: string;
  status: string;
  capacity: number | null;
  area_sqm: number | null;
};

type PublicSpacePhotoRecord = {
  object_path: string;
  source_filename: string;
  caption: string | null;
  sort_order: number;
};

type PublicSpacePhoto = {
  id: string;
  url: string;
  caption: string | null;
  source_filename: string;
};

type PublicTourPhotoRecord = {
  object_path: string;
  sort_order: number;
};

type PublicBookingSpaceSelectProps = {
  value: string;
  spaces: PublicBookingSpaceOption[];
  onChange: (spaceId: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

function getSpaceDetails(space: PublicBookingSpaceOption) {
  const capacity =
    space.capacity === null
      ? "Capacity not recorded"
      : `${space.capacity} ${space.capacity === 1 ? "person" : "people"}`;
  const area = space.area_sqm === null ? "Size not recorded" : `${space.area_sqm} m²`;
  return `${capacity} · ${area}`;
}

export function PublicBookingSpaceSelect({
  value,
  spaces,
  onChange,
  disabled = false,
  placeholder = "Select a space",
}: PublicBookingSpaceSelectProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [photoSpace, setPhotoSpace] = useState<PublicBookingSpaceOption | null>(null);
  const [photos, setPhotos] = useState<PublicSpacePhoto[]>([]);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [photosError, setPhotosError] = useState("");

  const selectedSpace = spaces.find((space) => space.id === value) ?? null;

  useEffect(() => {
    if (!photoSpace) return;
    let active = true;
    let loadedPhotos: PublicSpacePhoto[] = [];

    const loadPhotos = async () => {
      const supabase = getSupabaseClient();

      setPhotosLoading(true);
      setPhotosError("");
      setPhotos([]);
      setPhotoIndex(0);

      const officeNumber = photoSpace.space_name.match(/\d+/)?.[0] ?? null;
      const staticPhotos = getFacilitySpaceTourImages({
        branch_name: photoSpace.branch_name,
        category: photoSpace.category,
        name: photoSpace.space_name,
        office_number: officeNumber,
        status: photoSpace.status,
      }).map((url, index) => ({
        id: `static-${index}-${url}`,
        url,
        caption: null,
        source_filename: photoSpace.space_name,
      }));
      loadedPhotos = [...staticPhotos];
      setPhotos(loadedPhotos);

      if (photoSpace.status === "shared") {
        if (!supabase) throw new Error("Space photos are not configured.");
        const { data, error } = await supabase.rpc("get_public_booking_space_photos", {
          p_space_id: photoSpace.id,
        });
        if (error) throw new Error(`Could not load photos: ${error.message}`);

        const records = (data ?? []) as PublicSpacePhotoRecord[];
        if (records.length > 0) {
          const { data: signedPhotos, error: signedError } = await supabase.storage
            .from("facility-space-photos")
            .createSignedUrls(
              records.map((record) => record.object_path),
              60 * 60,
            );
          if (signedError) throw new Error(`Could not open space photos: ${signedError.message}`);

          const signedUrlByPath = new Map<string, string>();
          const failedPaths = new Set<string>();
          for (const photo of signedPhotos ?? []) {
            if (photo.path && photo.signedUrl && !photo.error) {
              signedUrlByPath.set(photo.path, photo.signedUrl);
            } else if (photo.path) {
              failedPaths.add(photo.path);
            }
          }

          loadedPhotos = [
            ...loadedPhotos,
            ...records.flatMap((record) => {
              const url = signedUrlByPath.get(record.object_path);
              return url
                ? [
                    {
                      id: record.object_path,
                      url,
                      caption: record.caption,
                      source_filename: record.source_filename,
                    },
                  ]
                : [];
            }),
          ];
          if (failedPaths.size > 0) {
            setPhotosError(
              `${failedPaths.size} photo${failedPaths.size === 1 ? "" : "s"} could not be opened.`,
            );
          }
        }
      }

      if (photoSpace.category === "office" && photoSpace.status === "vacant") {
        if (!supabase) throw new Error("Space photos are not configured.");
        const { data, error } = await supabase
          .from("facility_space_tour_photos")
          .select("object_path,sort_order")
          .eq("space_id", photoSpace.id)
          .order("sort_order");
        if (error) throw new Error(`Could not load published office photos: ${error.message}`);

        const tourPhotos = (data ?? []) as PublicTourPhotoRecord[];
        loadedPhotos = [
          ...loadedPhotos,
          ...tourPhotos.map((photo) => ({
            id: photo.object_path,
            url: supabase.storage
              .from("facility-vacant-tour-photos")
              .getPublicUrl(photo.object_path).data.publicUrl,
            caption: null,
            source_filename: photoSpace.space_name,
          })),
        ];
      }

      if (!active) return;
      setPhotos(loadedPhotos);
      setPhotosLoading(false);
    };

    void loadPhotos().catch((cause: unknown) => {
      if (!active) return;
      setPhotos(loadedPhotos);
      setPhotosError(cause instanceof Error ? cause.message : "Could not load space photos.");
      setPhotosLoading(false);
    });

    return () => {
      active = false;
    };
  }, [photoSpace]);

  const openPhotos = (space: PublicBookingSpaceOption) => {
    setPickerOpen(false);
    setPhotoSpace(space);
    setPhotos([]);
    setPhotosError("");
    setPhotosLoading(true);
    setPhotoIndex(0);
  };

  const closePhotos = () => setPhotoSpace(null);
  const selectedPhoto = photos[photoIndex] ?? null;

  return (
    <>
      <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            disabled={disabled || spaces.length === 0}
            className="w-full justify-between bg-muted/30 text-left font-normal"
          >
            {selectedSpace ? (
              <span className="min-w-0">
                <span className="block truncate">{selectedSpace.space_name}</span>
                <span className="block truncate text-xs text-muted-foreground">
                  {getSpaceDetails(selectedSpace)}
                </span>
              </span>
            ) : (
              <span className="truncate text-muted-foreground">{placeholder}</span>
            )}
            <ChevronDown className="ml-3 size-4 shrink-0 opacity-60" aria-hidden="true" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-2">
          <div className="max-h-72 overflow-y-auto" aria-label="Available spaces">
            {spaces.map((space) => (
              <div key={space.id} className="flex items-center gap-2 border-b py-1 last:border-b-0">
                <Button
                  type="button"
                  variant={space.id === value ? "secondary" : "ghost"}
                  aria-pressed={space.id === value}
                  className="h-auto min-w-0 flex-1 justify-start px-2 py-2 text-left"
                  onClick={() => {
                    onChange(space.id);
                    setPickerOpen(false);
                  }}
                >
                  <span className="min-w-0">
                    <span className="block truncate">{space.space_name}</span>
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {getSpaceDetails(space)}
                    </span>
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`View photos of ${space.space_name}`}
                  className="shrink-0 px-1.5"
                  onClick={() => openPhotos(space)}
                >
                  <Badge variant="outline" className="gap-1 whitespace-nowrap">
                    <Images className="size-3.5" aria-hidden="true" />
                    View photos
                  </Badge>
                </Button>
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <Dialog
        open={photoSpace !== null}
        onOpenChange={(open) => {
          if (!open) closePhotos();
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>
              {photoSpace ? `${photoSpace.space_name} photos` : "Space photos"}
            </DialogTitle>
            <DialogDescription>
              {photoSpace ? `${photoSpace.branch_name} · ${getSpaceDetails(photoSpace)}` : ""}
            </DialogDescription>
          </DialogHeader>

          {photosLoading ? (
            <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              Loading photos…
            </div>
          ) : null}

          {!photosLoading && photosError ? (
            <p
              role="alert"
              className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
            >
              {photosError}
            </p>
          ) : null}

          {!photosLoading && photos.length > 0 && selectedPhoto ? (
            <div>
              <div className="relative flex min-h-64 items-center justify-center overflow-hidden rounded-lg bg-muted sm:min-h-[28rem]">
                <img
                  src={selectedPhoto.url}
                  alt={selectedPhoto.caption || `${photoSpace?.space_name ?? "Space"} photo`}
                  className={`max-h-[70vh] w-full object-contain ${
                    photoSpace?.branch_name === "Kyalami" ? photoEnhancementFilterClass : ""
                  }`}
                />
                {photos.length > 1 ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      aria-label="Previous photo"
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full shadow"
                      onClick={() =>
                        setPhotoIndex((index) => (index - 1 + photos.length) % photos.length)
                      }
                    >
                      <ChevronLeft className="size-5" />
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      aria-label="Next photo"
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full shadow"
                      onClick={() => setPhotoIndex((index) => (index + 1) % photos.length)}
                    >
                      <ChevronRight className="size-5" />
                    </Button>
                  </>
                ) : null}
              </div>
              <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                <span className="truncate text-muted-foreground">
                  {selectedPhoto.caption || selectedPhoto.source_filename}
                </span>
                {photos.length > 1 ? (
                  <span className="shrink-0 text-muted-foreground">
                    {photoIndex + 1} / {photos.length}
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}

          {!photosLoading && !photosError && photos.length === 0 ? (
            <div className="grid min-h-48 place-items-center rounded-lg border border-dashed bg-muted/20 p-6 text-center">
              <p className="max-w-sm text-sm text-muted-foreground">
                Photos for this space are not available yet. Please check back soon.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}
