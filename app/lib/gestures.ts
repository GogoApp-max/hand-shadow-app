// Gesture templates: 21 landmark points normalized to
// (wrist=origin, unit=wrist-to-middle-mcp distance).
// Each entry is 42 values: [x0,y0, x1,y1, ..., x20,y20].
// Landmark order follows MediaPipe HandLandmarker convention:
//   0=wrist, 1-4=thumb, 5-8=index, 9-12=middle,
//   13-16=ring, 17-20=pinky
// TODO: replace the placeholder [] arrays with real captured coords
// (use ?debug in the URL to print normalized coords to console).

export interface GestureTemplate {
  name: string;
  displayLabel: string;
  successMessage: string;
  normalizedLandmarks: number[];
}

export const GESTURES: GestureTemplate[] = [
  {
    name: "rabbit",
    displayLabel: "兔子手影：食指和中指伸直，其余手指握拳",
    successMessage: "太棒了！你做出了小兔子！",
    // 42 normalized values (x,y) for each of 21 landmarks
    normalizedLandmarks: [],
  },
  {
    name: "dog",
    displayLabel: "小狗手影：四指并拢前伸，拇指竖起",
    successMessage: "厉害！你做出了小狗！",
    normalizedLandmarks: [],
  },
];
