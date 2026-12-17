/** Hide chat while an assessment player is open; review screens stay accessible. */
export function isFloatingTutorHidden(pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "");
  return /^\/student\/(?:reading|listening|writing|speaking)\/attempts\/[^/]+(?:\/examiner)?$/.test(path)
    || path === "/student/placement-test/mocktest";
}
