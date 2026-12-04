import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { unionStationMenuDocuments } from "@/lib/union-station-menu";

export function UnionStationMenuPicker({
  selectedItemIds,
  onToggle,
  idPrefix,
}: {
  selectedItemIds: string[];
  onToggle: (itemId: string) => void;
  idPrefix: string;
}) {
  const selectedItems = new Set(selectedItemIds);

  return (
    <section className="space-y-2 rounded-md border p-3">
      <div>
        <h3 className="text-sm font-medium">Choose menu items</h3>
        <p className="mt-1 text-xs text-muted-foreground">
          Select preferred dishes and drinks; your choices will be included with the event enquiry.
        </p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {unionStationMenuDocuments.map((document) => (
          <a
            key={document.id}
            href={document.href}
            target="_blank"
            rel="noreferrer"
            className="font-medium text-brand underline underline-offset-4"
          >
            View {document.title} PDF
          </a>
        ))}
      </div>
      <div className="space-y-2">
        {unionStationMenuDocuments.map((document) => (
          <details key={document.id} className="rounded-md border bg-background">
            <summary className="cursor-pointer px-3 py-2 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {document.title}
            </summary>
            <div className="space-y-4 border-t p-3">
              {document.groups.map((group) => {
                const selectedCount = group.choices.filter((choice) => selectedItems.has(choice.id)).length;
                const atLimit = group.maxSelections !== undefined && selectedCount >= group.maxSelections;
                return (
                  <fieldset key={group.id} className="space-y-2">
                    <legend className="text-xs font-semibold">
                      {group.label}
                      {group.maxSelections !== undefined && (
                        <span className="ml-1 font-normal text-muted-foreground">
                          ({selectedCount}/{group.maxSelections} selected)
                        </span>
                      )}
                    </legend>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {group.choices.map((choice) => {
                        const checked = selectedItems.has(choice.id);
                        const inputId = `${idPrefix}-${choice.id}`;
                        return (
                          <div key={choice.id} className="flex items-start gap-2">
                            <Checkbox
                              id={inputId}
                              checked={checked}
                              disabled={!checked && atLimit}
                              onCheckedChange={() => onToggle(choice.id)}
                            />
                            <Label htmlFor={inputId} className="cursor-pointer text-xs font-normal leading-5">
                              {choice.label}
                            </Label>
                          </div>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              })}
            </div>
          </details>
        ))}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">
        {selectedItemIds.length} menu item{selectedItemIds.length === 1 ? "" : "s"} selected.
      </p>
    </section>
  );
}
