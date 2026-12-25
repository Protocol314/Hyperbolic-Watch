import SwiftUI

struct HyperbolicClockView: View {
    @Environment(\.isLuminanceReduced) private var isLuminanceReduced

    @AppStorage(HyperbolicSettingsKey.preset) private var presetRaw = TilingPreset.hex4.rawValue
    @AppStorage(HyperbolicSettingsKey.maxDepth) private var maxDepth = 3
    @AppStorage(HyperbolicSettingsKey.clockScale) private var clockScale = 0.94
    @AppStorage(HyperbolicSettingsKey.maxOffset) private var maxOffset = 0.82
    @AppStorage(HyperbolicSettingsKey.sweepSeconds) private var sweepSeconds = true
    @AppStorage(HyperbolicSettingsKey.enableLOD) private var enableLOD = true
    @AppStorage(HyperbolicSettingsKey.highlightMirror) private var highlightMirror = true
    @AppStorage(HyperbolicSettingsKey.showGenerators) private var showGenerators = false

    @State private var tiling = HyperbolicTiling.build()
    @State private var camera = MobiusTransform.identity
    @State private var crownValue: Double = 0
    @State private var lastDragLocation: CGPoint?
    @State private var showSettings = false

    private var activePreset: TilingPreset {
        TilingPreset(rawValue: presetRaw) ?? .hex4
    }

    private var tilingKey: String {
        "\(presetRaw)-\(maxDepth)-\(Int((clockScale * 100).rounded()))"
    }

    var body: some View {
        GeometryReader { geo in
            let diskRadius = min(geo.size.width, geo.size.height) / 2 * 0.95
            let interval = sweepSeconds ? (1.0 / 30.0) : 1.0

            TimelineView(.animation(minimumInterval: interval, paused: isLuminanceReduced)) { timeline in
                Canvas { context, size in
                    renderScene(
                        context: &context,
                        size: size,
                        date: timeline.date,
                        camera: camera,
                        isAmbient: isLuminanceReduced
                    )
                }
            }
            .background(Color.black)
            .contentShape(Rectangle())
            .gesture(
                DragGesture(minimumDistance: 2)
                    .onChanged { value in
                        guard !isLuminanceReduced, !showSettings, diskRadius > 1 else { return }
                        let prev = lastDragLocation ?? value.startLocation
                        let dx = Double((value.location.x - prev.x) / diskRadius)
                        let dy = Double((value.location.y - prev.y) / diskRadius)
                        lastDragLocation = value.location

                        let delta = Complex(dx, dy).clampedMagnitude(0.35)
                        camera = MobiusTransform.translation(delta)
                            .composed(with: camera)
                            .clamped(maxOffset: maxOffset)
                    }
                    .onEnded { _ in
                        lastDragLocation = nil
                    }
            )
            .simultaneousGesture(
                TapGesture(count: 2).onEnded {
                    guard !isLuminanceReduced, !showSettings else { return }
                    camera = .identity
                }
            )
            .simultaneousGesture(
                LongPressGesture(minimumDuration: 0.6).onEnded { _ in
                    guard !isLuminanceReduced else { return }
                    showSettings = true
                }
            )
            .focusable(!showSettings)
            .digitalCrownRotation($crownValue)
            .onChange(of: crownValue) { oldValue, newValue in
                guard !isLuminanceReduced, !showSettings else { return }
                let deltaRad = (newValue - oldValue) * 0.15
                guard abs(deltaRad) < 5.0 else { return }
                camera = MobiusTransform.rotation(deltaRad)
                    .composed(with: camera)
                    .clamped(maxOffset: maxOffset)
            }
        }
        .ignoresSafeArea()
        .onAppear {
            rebuildTiling()
        }
        .onChange(of: tilingKey) { _, _ in
            rebuildTiling()
        }
        .onChange(of: maxOffset) { _, newValue in
            camera = camera.clamped(maxOffset: newValue)
        }
        .sheet(isPresented: $showSettings) {
            HyperbolicSettingsView {
                camera = .identity
            }
        }
    }

    private func rebuildTiling() {
        tiling = HyperbolicTiling.build(
            p: activePreset.p,
            q: activePreset.q,
            maxDepth: maxDepth,
            clockScale: clockScale
        )
    }

    private func renderScene(
        context: inout GraphicsContext,
        size: CGSize,
        date: Date,
        camera: MobiusTransform,
        isAmbient: Bool
    ) {
        let calendar = Calendar.current
        let hour = Double(calendar.component(.hour, from: date) % 12)
        let minute = Double(calendar.component(.minute, from: date))
        let second = Double(calendar.component(.second, from: date))
        let nanosecond = Double(calendar.component(.nanosecond, from: date))
        let smoothSecond = (sweepSeconds && !isAmbient) ? (second + nanosecond / 1_000_000_000.0) : second

        let minuteVal = minute + (isAmbient ? 0.0 : smoothSecond / 60.0)
        let hourAngle = (hour + minuteVal / 60.0) * .pi / 6.0 - .pi / 2.0
        let minuteAngle = minuteVal * .pi / 30.0 - .pi / 2.0
        let secondAngle = smoothSecond * .pi / 30.0 - .pi / 2.0

        let r0 = tiling.baseClockRadius
        let hourTip = Complex(cos(hourAngle) * r0 * 0.50, sin(hourAngle) * r0 * 0.50)
        let hourMid = hourTip * 0.5
        let minuteTip = Complex(cos(minuteAngle) * r0 * 0.76, sin(minuteAngle) * r0 * 0.76)
        let minuteMid = minuteTip * 0.5
        let secondTip = Complex(cos(secondAngle) * r0 * 0.86, sin(secondAngle) * r0 * 0.86)
        let secondMid = secondTip * 0.5

        let diskCenter = CGPoint(x: size.width / 2, y: size.height / 2)
        let diskRadius = min(size.width, size.height) / 2 * 0.95
        let diskRect = CGRect(
            x: diskCenter.x - diskRadius,
            y: diskCenter.y - diskRadius,
            width: diskRadius * 2,
            height: diskRadius * 2
        )
        let diskPath = Path(ellipseIn: diskRect)

        var clipped = context
        clipped.clip(to: diskPath)

        if showGenerators && !isAmbient {
            for arc in tiling.generatorArcs {
                var path = Path()
                for (index, pt) in arc.enumerated() {
                    let screenPt = toScreen(camera.apply(pt), diskCenter: diskCenter, diskRadius: diskRadius)
                    if index == 0 { path.move(to: screenPt) } else { path.addLine(to: screenPt) }
                }
                clipped.stroke(path, with: .color(Color(red: 0.38, green: 0.65, blue: 0.98).opacity(0.32)), lineWidth: 1)
            }
        }

        let refRadius = max(tiling.baseClockRadius, 0.05)

        for tile in tiling.tiles {
            drawTile(
                context: &clipped,
                tile: tile,
                camera: camera,
                diskCenter: diskCenter,
                diskRadius: diskRadius,
                refRadius: refRadius,
                hourMid: hourMid,
                hourTip: hourTip,
                minuteMid: minuteMid,
                minuteTip: minuteTip,
                secondMid: secondMid,
                secondTip: secondTip,
                isAmbient: isAmbient
            )
        }

        let borderColor = isAmbient ? Color.gray.opacity(0.5) : Color(red: 1.0, green: 0.42, blue: 0.0)
        context.stroke(diskPath, with: .color(borderColor), lineWidth: 2)
    }

    private func drawTile(
        context: inout GraphicsContext,
        tile: HyperbolicTile,
        camera: MobiusTransform,
        diskCenter: CGPoint,
        diskRadius: CGFloat,
        refRadius: Double,
        hourMid: Complex,
        hourTip: Complex,
        minuteMid: Complex,
        minuteTip: Complex,
        secondMid: Complex,
        secondTip: Complex,
        isAmbient: Bool
    ) {
        let (viewCenter, viewRadius) = camera.applyCircle(
            center: tile.circleCenter,
            radius: tile.circleRadius
        )
        let screenRadius = CGFloat(viewRadius) * diskRadius
        if enableLOD && screenRadius < 2.0 { return }

        let screenCenter = toScreen(viewCenter, diskCenter: diskCenter, diskRadius: diskRadius)
        let screenPivot = toScreen(camera.apply(tile.pivot), diskCenter: diskCenter, diskRadius: diskRadius)
        let weightScale = min(max(CGFloat(viewRadius / refRadius), 0.22), 1.0)
        let emphasizeMirror = highlightMirror && tile.inverted

        let primaryColor: Color = {
            if isAmbient { return Color.white.opacity(0.75) }
            return emphasizeMirror ? Color(red: 1.0, green: 0.72, blue: 0.30) : .white
        }()
        let secondColor = emphasizeMirror
            ? Color(red: 0.31, green: 0.76, blue: 0.97)
            : Color(red: 1.0, green: 0.42, blue: 0.0)

        let dialRect = CGRect(
            x: screenCenter.x - screenRadius,
            y: screenCenter.y - screenRadius,
            width: screenRadius * 2,
            height: screenRadius * 2
        )
        let dialPath = Path(ellipseIn: dialRect)

        if !isAmbient {
            let fillColor = emphasizeMirror
                ? Color(red: 0.14, green: 0.08, blue: 0.04)
                : Color(red: 0.08, green: 0.09, blue: 0.12)
            context.fill(dialPath, with: .color(fillColor))
        }
        context.stroke(
            dialPath,
            with: .color(primaryColor.opacity(isAmbient ? 0.45 : 0.55)),
            lineWidth: max(1.2 * weightScale, 0.75)
        )

        if !enableLOD || screenRadius >= 14.0 {
            let majorWidth = max(1.5 * weightScale, 0.8)
            let minorWidth = max(0.8 * weightScale, 0.5)
            for tick in tile.ticks {
                var tickPath = Path()
                tickPath.move(to: toScreen(camera.apply(tick.start), diskCenter: diskCenter, diskRadius: diskRadius))
                tickPath.addLine(to: toScreen(camera.apply(tick.end), diskCenter: diskCenter, diskRadius: diskRadius))
                context.stroke(
                    tickPath,
                    with: .color(primaryColor.opacity(tick.isMajor ? 0.85 : 0.45)),
                    style: StrokeStyle(lineWidth: tick.isMajor ? majorWidth : minorWidth, lineCap: .round)
                )
            }
        }

        let useCurved = !enableLOD || screenRadius >= 12.0

        drawHand(
            context: &context,
            tile: tile,
            camera: camera,
            screenPivot: screenPivot,
            mid: hourMid,
            tip: hourTip,
            diskCenter: diskCenter,
            diskRadius: diskRadius,
            color: primaryColor,
            lineWidth: max(2.8 * weightScale, 0.9),
            curved: useCurved
        )
        drawHand(
            context: &context,
            tile: tile,
            camera: camera,
            screenPivot: screenPivot,
            mid: minuteMid,
            tip: minuteTip,
            diskCenter: diskCenter,
            diskRadius: diskRadius,
            color: primaryColor,
            lineWidth: max(1.9 * weightScale, 0.75),
            curved: useCurved
        )

        if !isAmbient, (!enableLOD || screenRadius >= 8.0) {
            drawHand(
                context: &context,
                tile: tile,
                camera: camera,
                screenPivot: screenPivot,
                mid: secondMid,
                tip: secondTip,
                diskCenter: diskCenter,
                diskRadius: diskRadius,
                color: secondColor,
                lineWidth: max(1.0 * weightScale, 0.6),
                curved: useCurved
            )
        }

        if !enableLOD || screenRadius >= 10.0 {
            let pinR = max(2.0 * weightScale, 1.0)
            let pinRect = CGRect(x: screenPivot.x - pinR, y: screenPivot.y - pinR, width: pinR * 2, height: pinR * 2)
            context.fill(Path(ellipseIn: pinRect), with: .color(isAmbient ? .gray : secondColor))
        }
    }

    private func drawHand(
        context: inout GraphicsContext,
        tile: HyperbolicTile,
        camera: MobiusTransform,
        screenPivot: CGPoint,
        mid: Complex,
        tip: Complex,
        diskCenter: CGPoint,
        diskRadius: CGFloat,
        color: Color,
        lineWidth: CGFloat,
        curved: Bool
    ) {
        let screenTip = toScreen(camera.apply(tile.transform(tip)), diskCenter: diskCenter, diskRadius: diskRadius)
        var path = Path()
        path.move(to: screenPivot)
        if curved {
            let screenMid = toScreen(camera.apply(tile.transform(mid)), diskCenter: diskCenter, diskRadius: diskRadius)
            path.addLine(to: screenMid)
        }
        path.addLine(to: screenTip)
        context.stroke(
            path,
            with: .color(color),
            style: StrokeStyle(lineWidth: lineWidth, lineCap: .round, lineJoin: .round)
        )
    }

    private func toScreen(_ z: Complex, diskCenter: CGPoint, diskRadius: CGFloat) -> CGPoint {
        CGPoint(
            x: diskCenter.x + CGFloat(z.re) * diskRadius,
            y: diskCenter.y + CGFloat(z.im) * diskRadius
        )
    }
} 
