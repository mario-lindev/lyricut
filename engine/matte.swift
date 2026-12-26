// matte <framesDir> <outDir> [x y]  - lifts the main subject of every frame with Apple Vision.
// x y (0-1, top-left origin) picks the subject under/nearest that point; default is the largest near centre.
import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers

let a = CommandLine.arguments
let files = try FileManager.default.contentsOfDirectory(atPath: a[1]).filter { $0.hasSuffix(".jpg") }.sorted()
let px = a.count > 4 ? Double(a[3])! : 0.5, py = a.count > 4 ? Double(a[4])! : 0.5
let ctx = CIContext()
let lock = NSLock(); var failed = 0
DispatchQueue.concurrentPerform(iterations: files.count) { i in
  autoreleasepool {
    let url = URL(fileURLWithPath: a[1] + "/" + files[i])
    guard let ci = CIImage(contentsOf: url) else { return }
    let req = VNGenerateForegroundInstanceMaskRequest()
    let h = VNImageRequestHandler(ciImage: ci)
    try? h.perform([req])
    var out = CIImage(color: .black).cropped(to: ci.extent)
    if let r = req.results?.first {
      let m = r.instanceMask
      CVPixelBufferLockBaseAddress(m, .readOnly)
      let w = CVPixelBufferGetWidth(m), hh = CVPixelBufferGetHeight(m), bpr = CVPixelBufferGetBytesPerRow(m)
      let p = CVPixelBufferGetBaseAddress(m)!.assumingMemoryBound(to: UInt8.self)
      var score = [Int: Double]()
      for y in stride(from: 0, to: hh, by: 2) { for x in stride(from: 0, to: w, by: 2) {
        let v = Int(p[y * bpr + x]); if v == 0 { continue }
        let dx = Double(x) / Double(w) - px, dy = Double(y) / Double(hh) - py
        score[v, default: 0] += exp(-(dx * dx + dy * dy) * 9)
      } }
      CVPixelBufferUnlockBaseAddress(m, .readOnly)
      if let best = score.max(by: { $0.value < $1.value })?.key,
         let buf = try? r.generateScaledMaskForImage(forInstances: IndexSet(integer: best), from: h) {
        out = CIImage(cvPixelBuffer: buf)
      }
    } else { lock.lock(); failed += 1; lock.unlock() }
    let dst = URL(fileURLWithPath: a[2] + "/" + files[i].replacingOccurrences(of: ".jpg", with: ".png"))
    try? ctx.writePNGRepresentation(of: out, to: dst, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
  }
}
print("mattes: \(files.count) frames, \(failed) without a subject")
