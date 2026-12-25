import SwiftUI

enum TilingPreset: String, CaseIterable, Identifiable {
    case hex4 = "6,4"
    case pent4 = "5,4"
    case hept3 = "7,3"
    case sq5 = "4,5"
    case oct3 = "8,3"

    var id: String { rawValue }

    var p: Int {
        switch self {
        case .hex4: return 6
        case .pent4: return 5
        case .hept3: return 7
        case .sq5: return 4
        case .oct3: return 8
        }
    }

    var q: Int {
        switch self {
        case .hex4: return 4
        case .pent4: return 4
        case .hept3: return 3
        case .sq5: return 5
        case .oct3: return 3
        }
    }

    var label: String { "{\(p), \(q)}" }
}

enum HyperbolicSettingsKey {
    static let preset = "hw_preset"
    static let maxDepth = "hw_max_depth"
    static let clockScale = "hw_clock_scale"
    static let maxOffset = "hw_max_offset"
    static let sweepSeconds = "hw_sweep_seconds"
    static let enableLOD = "hw_enable_lod"
    static let highlightMirror = "hw_highlight_mirror"
    static let showGenerators = "hw_show_generators"
}

struct HyperbolicSettingsView: View {
    @Environment(\.dismiss) private var dismiss

    @AppStorage(HyperbolicSettingsKey.preset) private var presetRaw = TilingPreset.hex4.rawValue
    @AppStorage(HyperbolicSettingsKey.maxDepth) private var maxDepth = 3
    @AppStorage(HyperbolicSettingsKey.clockScale) private var clockScale = 0.94
    @AppStorage(HyperbolicSettingsKey.maxOffset) private var maxOffset = 0.82
    @AppStorage(HyperbolicSettingsKey.sweepSeconds) private var sweepSeconds = true
    @AppStorage(HyperbolicSettingsKey.enableLOD) private var enableLOD = true
    @AppStorage(HyperbolicSettingsKey.highlightMirror) private var highlightMirror = true
    @AppStorage(HyperbolicSettingsKey.showGenerators) private var showGenerators = false

    let onResetCamera: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                Section("타일링 기하") {
                    Picker("프리셋", selection: $presetRaw) {
                        ForEach(TilingPreset.allCases) { preset in
                            Text(preset.label).tag(preset.rawValue)
                        }
                    }

                    Stepper(value: $maxDepth, in: 1...4) {
                        Text("깊이: \(maxDepth)")
                    }

                    Stepper(value: $clockScale, in: 0.70...0.98, step: 0.04) {
                        Text("반지름: \(Int((clockScale * 100).rounded()))%")
                    }
                }

                Section("렌더링 및 카메라") {
                    Stepper(value: $maxOffset, in: 0.40...0.92, step: 0.06) {
                        Text(String(format: "이동 반경: %.2f", maxOffset))
                    }

                    Toggle("부드러운 초침", isOn: $sweepSeconds)
                    Toggle("동적 LOD", isOn: $enableLOD)
                    Toggle("미러 색상 강조", isOn: $highlightMirror)
                    Toggle("생성원 가이드", isOn: $showGenerators)
                }

                Section {
                    Button("카메라 원점 복귀") {
                        onResetCamera()
                        dismiss()
                    }

                    Button("기본값 복원", role: .destructive) {
                        presetRaw = TilingPreset.hex4.rawValue
                        maxDepth = 3
                        clockScale = 0.94
                        maxOffset = 0.82
                        sweepSeconds = true
                        enableLOD = true
                        highlightMirror = true
                        showGenerators = false
                        onResetCamera()
                    }
                }
            }
            .navigationTitle("시계 설정")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("완료") { dismiss() }
                }
            }
        }
    }
} 
