import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Images } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getFacilitySpaceTourImages } from "@/lib/facility-space-tour-images";
import { photoEnhancementFilterClass } from "@/lib/photo-enhancement";
import { getSupabaseClient } from "@/lib/supabase";

type GalleryPhotoRow = {
  space_id: string;
  branch_id: string;
  branch_name: string;
  space_name: string;
  category: string;
  status: string;
  is_bookable: boolean;
  office_number: string | null;
  capacity: number | null;
  area_sqm: number | null;
  photo_id: string;
  object_path: string;
  source_filename: string;
  caption: string | null;
  sort_order: number;
};

type GalleryPhoto = {
  id: string;
  source_filename: string;
  caption: string | null;
  sort_order: number;
  url: string;
  isKnownLandscape?: boolean;
};

type GallerySpace = {
  id: string;
  branch_id: string;
  branch_name: string;
  name: string;
  category: string;
  status: string;
  is_bookable: boolean;
  office_number: string | null;
  capacity: number | null;
  area_sqm: number | null;
  photos: GalleryPhoto[];
};

export type BookableGallerySpace = Pick<
  GallerySpace,
  "id" | "branch_id" | "branch_name" | "name" | "category" | "status" | "office_number"
>;

type AvailableFacilitySpacesGalleryProps = {
  onBookSpace?: (space: BookableGallerySpace) => void;
};

function LandscapeCardImage({
  photos,
  alt,
  enhance = false,
}: {
  photos: GalleryPhoto[];
  alt: string;
  enhance?: boolean;
}) {
  const [photoIndex, setPhotoIndex] = useState(0);
  const [verifiedLandscape, setVerifiedLandscape] = useState(false);
  const photo = photos[photoIndex] ?? null;

  useEffect(() => {
    setPhotoIndex(0);
    setVerifiedLandscape(Boolean(photos[0]?.isKnownLandscape));
  }, [photos]);

  return (
    <div className="relative aspect-[16/10] w-full bg-muted">
      {photo ? (
        <img
          key={photo.id}
          src={photo.url}
          alt={alt}
          className={`h-full w-full object-cover transition group-hover:scale-[1.02] ${
            enhance && !photo.id.startsWith("tour-") ? photoEnhancementFilterClass : ""
          }`}
          style={{
            visibility: photo.isKnownLandscape || verifiedLandscape ? "visible" : "hidden",
          }}
          onLoad={(event) => {
            const image = event.currentTarget;
            if (image.naturalWidth > image.naturalHeight) {
              setVerifiedLandscape(true);
            } else {
              setVerifiedLandscape(false);
              setPhotoIndex((index) => index + 1);
            }
          }}
          onError={() => {
            setVerifiedLandscape(false);
            setPhotoIndex((index) => index + 1);
          }}
        />
      ) : (
        <div className="grid h-full place-items-center px-4 text-center text-xs text-muted-foreground">
          No landscape photo available
        </div>
      )}
    </div>
  );
}

export function AvailableFacilitySpacesGallery({
  onBookSpace,
}: AvailableFacilitySpacesGalleryProps) {
  const [spaces, setSpaces] = useState<GallerySpace[]>([]);
  const [selectedSpace, setSelectedSpace] = useState<GallerySpace | null>(null);
  const [photoIndex, setPhotoIndex] = useState(0);
  const [photoDirection, setPhotoDirection] = useState<-1 | 1>(1);
  const [verifiedLandscapePhotoIds, setVerifiedLandscapePhotoIds] = useState<Set<string>>(
    new Set(),
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const loadGallery = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        setError("Workspace data is not configured.");
        setLoading(false);
        return;
      }

      const { data, error: galleryError } = await supabase.rpc(
        "get_available_facility_space_gallery",
      );
      if (!active) return;
      if (galleryError) {
        setError(`Could not load available-space photos: ${galleryError.message}`);
        setLoading(false);
        return;
      }

      const rows = (data ?? []) as GalleryPhotoRow[];
      const paths = [...new Set(rows.map((row) => row.object_path))];
      if (!paths.length) {
        setSpaces([]);
        setLoading(false);
        return;
      }

      const signedUrlByPath = new Map<string, string>();
      const failedPhotoPaths = new Set<string>();
      for (let offset = 0; offset < paths.length; offset += 50) {
        const { data: signedPhotos, error: signedError } = await supabase.storage
          .from("facility-space-photos")
          .createSignedUrls(paths.slice(offset, offset + 50), 60 * 60);
        if (!active) return;
        if (signedError) {
          setError(`Could not open available-space photos: ${signedError.message}`);
          setLoading(false);
          return;
        }
        for (const photo of signedPhotos ?? []) {
          if (photo.path && photo.signedUrl && !photo.error) {
            signedUrlByPath.set(photo.path, photo.signedUrl);
          } else if (photo.path && photo.error) {
            failedPhotoPaths.add(photo.path);
          }
        }
      }

      const spacesById = new Map<string, GallerySpace>();
      for (const row of rows) {
        const signedUrl = signedUrlByPath.get(row.object_path);
        const space = spacesById.get(row.space_id) ?? {
          id: row.space_id,
          branch_id: row.branch_id,
          branch_name: row.branch_name,
          name: row.space_name,
          category: row.category,
          status: row.status,
          is_bookable: row.is_bookable,
          office_number: row.office_number,
          capacity: row.capacity,
          area_sqm: row.area_sqm,
          photos: getFacilitySpaceTourImages({
            branch_name: row.branch_name,
            category: row.category,
            name: row.space_name,
            office_number: row.office_number,
            status: row.status,
          }).map((url, index) => ({
            id: `tour-${row.space_id}-${index}`,
            source_filename: `Virtual tour image ${index + 1}`,
            caption: null,
            sort_order: index - 100,
            url,
            isKnownLandscape: true,
          })),
        };
        if (signedUrl) {
          space.photos.push({
            id: row.photo_id,
            source_filename: row.source_filename,
            caption: row.caption,
            sort_order: row.sort_order,
            url: signedUrl,
          });
        }
        spacesById.set(row.space_id, space);
      }
      setSpaces(
        [...spacesById.values()].map((space) => ({
          ...space,
          photos: space.photos.sort(
            (a, b) =>
              a.sort_order - b.sort_order || a.source_filename.localeCompare(b.source_filename),
          ),
        })),
      );
      setError(
        failedPhotoPaths.size
          ? `${failedPhotoPaths.size} photo${failedPhotoPaths.size === 1 ? "" : "s"} could not be opened. Other available photos are still shown.`
          : "",
      );
      setLoading(false);
    };

    void loadGallery().catch((cause: unknown) => {
      if (!active) return;
      setError(cause instanceof Error ? cause.message : "Could not load available-space photos.");
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedPhoto = selectedSpace?.photos[photoIndex] ?? null;
  const selectedPhotoIsLandscape =
    selectedPhoto?.isKnownLandscape === true ||
    (selectedPhoto ? verifiedLandscapePhotoIds.has(selectedPhoto.id) : false);

  const moveToAdjacentPhoto = (direction: -1 | 1) => {
    setPhotoDirection(direction);
    setPhotoIndex((index) => index + direction);
  };

  return (
    <section className="space-y-3">
      <div>
        <h2 className="font-display text-lg font-semibold">Available offices and spaces</h2>
        <p className="text-sm text-muted-foreground">
          Click a photo to view the space and its gallery.
        </p>
      </div>
      {error ? (
        <Alert>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {loading ? (
        <p className="text-sm text-muted-foreground">Loading available-space photos…</p>
      ) : spaces.length ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {spaces.map((space) => (
            <Card key={space.id} className="overflow-hidden">
              <button
                type="button"
                className="group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => {
                  setSelectedSpace(space);
                  setPhotoIndex(0);
                  setPhotoDirection(1);
                }}
                aria-label={`View photos of ${space.name}`}
              >
                <LandscapeCardImage
                  photos={space.photos}
                  alt={space.name}
                  enhance={space.branch_name === "Kyalami"}
                />
                <div className="space-y-2 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-medium">{space.name}</span>
                    <Badge variant="outline">
                      {space.status === "vacant" ? "Vacant" : "Shared"}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {space.branch_name} · {space.category.replaceAll("_", " ")}
                    {space.capacity !== null ? ` · ${space.capacity} people` : ""}
                    {space.area_sqm !== null ? ` · ${space.area_sqm} m²` : ""}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
                    <Images className="size-3.5" />
                    View {space.photos.length} photo{space.photos.length === 1 ? "" : "s"}
                  </span>
                </div>
              </button>
              {onBookSpace &&
              ((space.status === "shared" && space.is_bookable) ||
                (space.category === "office" && space.status === "vacant")) ? (
                <div className="border-t p-3">
                  <Button type="button" className="w-full" onClick={() => onBookSpace(space)}>
                    {space.category === "office" && space.status === "vacant"
                      ? "Request lease quote"
                      : "Book now"}
                  </Button>
                </div>
              ) : null}
            </Card>
          ))}
        </div>
      ) : (
        <p className="rounded-md border p-4 text-sm text-muted-foreground">
          No vacant offices or shared spaces with photos are available to view right now.
        </p>
      )}

      <Dialog
        open={Boolean(selectedSpace)}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedSpace(null);
            setPhotoIndex(0);
          }
        }}
      >
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle>{selectedSpace?.name ?? "Available space"}</DialogTitle>
            <DialogDescription>
              {selectedSpace
                ? `${selectedSpace.branch_name} · ${selectedSpace.category.replaceAll("_", " ")}`
                : ""}
            </DialogDescription>
          </DialogHeader>
          {selectedPhoto ? (
            <div className="space-y-3">
              <div className="grid min-h-[40vh] place-items-center rounded-md bg-muted">
                <img
                  src={selectedPhoto.url}
                  alt={selectedPhoto.caption || selectedPhoto.source_filename}
                  className={`max-h-[70vh] w-full rounded-md object-contain ${
                    selectedSpace?.branch_name === "Kyalami" &&
                    !selectedPhoto.id.startsWith("tour-")
                      ? photoEnhancementFilterClass
                      : ""
                  }`}
                  style={{ visibility: selectedPhotoIsLandscape ? "visible" : "hidden" }}
                  onLoad={(event) => {
                    const image = event.currentTarget;
                    if (image.naturalWidth > image.naturalHeight) {
                      setVerifiedLandscapePhotoIds((current) =>
                        new Set(current).add(selectedPhoto.id),
                      );
                    } else {
                      moveToAdjacentPhoto(photoDirection);
                    }
                  }}
                  onError={() => moveToAdjacentPhoto(photoDirection)}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={photoIndex === 0}
                  onClick={() => moveToAdjacentPhoto(-1)}
                >
                  <ChevronLeft className="mr-1 size-4" /> Previous
                </Button>
                <span className="text-xs text-muted-foreground">
                  {selectedPhotoIsLandscape ? "Landscape photo" : "Checking photo orientation…"}
                  {selectedPhoto.caption ? ` · ${selectedPhoto.caption}` : ""}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={photoIndex >= (selectedSpace?.photos.length ?? 1) - 1}
                  onClick={() => moveToAdjacentPhoto(1)}
                >
                  Next <ChevronRight className="ml-1 size-4" />
                </Button>
              </div>
            </div>
          ) : (
            <p className="rounded-md border p-4 text-sm text-muted-foreground">
              Checking for landscape photos…
            </p>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}
