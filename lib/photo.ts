const PHOTO = /^image\/|\.(jpe?g|png|webp|heic|heif)$/i;

/** Runs in the browser. Makes a phone photo small enough to send, and drops hidden details such as where it was taken. */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!PHOTO.test(file.type) && !PHOTO.test(file.name)) return file;
  const image = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!image) throw new Error("This browser can't open that photo. Save it as a JPG first, then try again.");
  const scale = Math.min(1, 2000 / Math.max(image.width, image.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.width * scale), height: Math.round(image.height * scale) });
  const pen = canvas.getContext("2d")!;
  pen.fillStyle = "#fff"; // a see-through picture would turn black as a JPG
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("We couldn't read that photo. Try another one.");
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "") || "photo"}.jpg`, { type: "image/jpeg" });
}
