/** A phone pauses the page and cuts its requests when someone switches apps or locks the screen. This waits until they are back. */
export const inFront = () => new Promise<void>((done) => {
  if (!document.hidden) return done();
  const look = () => { if (!document.hidden) { document.removeEventListener("visibilitychange", look); done(); } };
  document.addEventListener("visibilitychange", look);
});
