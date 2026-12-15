import kyalamiOffice202 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-202/IMG_20260915_092042.jpg";
import kyalamiOffice209 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-209/IMG_20260914_092107.jpg";
import kyalamiOffice210 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-210/IMG_20260914_092203.jpg";
import kyalamiOffice211 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-211/IMG_20260914_092430.jpg";
import kyalamiOffice317 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-317/IMG_20260703_105831.jpg";
import kyalamiOffice318 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-318/IMG_20260703_105925.jpg";
import kyalamiOffice320 from "../assets/virtual-tour/kyalami-vacant-enhanced/office-320/IMG_20260703_105421.jpg";
import rosebankBoardroom1 from "../assets/virtual-tour/rosebank/rosebank-boardroom-enhanced.jpg";
import rosebankBoardroom2 from "../assets/virtual-tour/rosebank/rosebank-boardroom-2-enhanced.jpg";
import rosebankBoardroom3 from "../assets/virtual-tour/rosebank/rosebank-boardroom-3-enhanced.jpg";
import rosebankOffice from "../assets/virtual-tour/rosebank/rosebank-office-enhanced.jpg";
import rosebankOffice2 from "../assets/virtual-tour/rosebank/rosebank-office-2-enhanced.jpg";

type FacilitySpaceTourImageRequest = {
  branch_name: string;
  category: string;
  name: string;
  office_number: string | null;
  status: string;
};

const kyalamiVacantOfficeImages: Record<string, string> = {
  "202": kyalamiOffice202,
  "209": kyalamiOffice209,
  "210": kyalamiOffice210,
  "211": kyalamiOffice211,
  "317": kyalamiOffice317,
  "318": kyalamiOffice318,
  "320": kyalamiOffice320,
};

export function getFacilitySpaceTourImages(space: FacilitySpaceTourImageRequest) {
  if (space.category === "meeting_room" && space.branch_name === "Kyalami") {
    const name = space.name.toLowerCase();
    if (name.includes("auditorium")) {
      return [
        "/kyalami-enhanced/auditorium-1.jpg",
        "/kyalami-enhanced/auditorium-2.jpg",
        "/kyalami-enhanced/auditorium-3.jpg",
        "/kyalami-enhanced/auditorium-4.jpg",
      ];
    }
    if (name.includes("conservatory")) return ["/kyalami-enhanced/conservatory-boardroom.jpg"];
    if (name.includes("yellow wood")) return ["/kyalami-enhanced/yellow-wood-boardroom.jpg"];
  }

  if (space.category === "meeting_room" && space.branch_name === "Rosebank") {
    const boardroomImages = [rosebankBoardroom1, rosebankBoardroom2, rosebankBoardroom3];
    const numberedBoardroom = space.name.match(/boardroom\s+(\d+)/i);
    if (numberedBoardroom) {
      const image = boardroomImages[Number(numberedBoardroom[1]) - 1];
      return image ? [image] : [];
    }
    return [rosebankBoardroom1, ...boardroomImages.slice(1)];
  }

  if (space.category === "office" && space.status === "vacant") {
    if (space.branch_name === "Kyalami" && space.office_number) {
      const image = kyalamiVacantOfficeImages[space.office_number];
      return image ? [image] : [];
    }
    if (space.branch_name === "Rosebank") return [rosebankOffice, rosebankOffice2];
  }

  return [];
}
