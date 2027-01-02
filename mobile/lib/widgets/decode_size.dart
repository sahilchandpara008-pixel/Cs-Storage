import 'dart:math' as math;

/// Pixel size to decode a cover-fit picture at, so it is not decoded at full
/// resolution. Only one side is set, so the picture keeps its shape.
///
/// * tall box (width < height, e.g. posters): height × pixel ratio × 1.25
/// * otherwise: the wider of the box width and height × 16/9, × pixel ratio
///   (a 16:9 video still is never blurry, whatever the box shape)
/// * unbounded or empty box: full size (both null)
({int? width, int? height}) coverDecodeSize(
  double width,
  double height,
  double pixelRatio,
) {
  if (!width.isFinite || !height.isFinite || width <= 0 || height <= 0) {
    return (width: null, height: null);
  }
  if (width < height) {
    return (width: null, height: (height * pixelRatio * 1.25).ceil());
  }
  return (
    width: (math.max(width, height * 16 / 9) * pixelRatio).ceil(),
    height: null,
  );
}
