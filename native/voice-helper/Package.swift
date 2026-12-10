// swift-tools-version: 6.0
import PackageDescription

let package = Package(
    name: "voice-helper",
    platforms: [.macOS(.v14)],
    products: [
        .executable(name: "voice-helper", targets: ["VoiceHelper"]),
        .executable(name: "fnpost", targets: ["FnPost"]),
        .executable(name: "disclaim", targets: ["Disclaim"]),
        .executable(name: "voice-calibrate", targets: ["VoiceCalibrate"]),
    ],
    dependencies: [
        .package(url: "https://github.com/FluidInference/FluidAudio.git", exact: "0.18.6"),
    ],
    targets: [
        .target(name: "VoiceHelperCore"),
        .executableTarget(
            name: "VoiceHelper",
            dependencies: [
                "VoiceHelperCore",
                .product(name: "FluidAudio", package: "FluidAudio"),
            ],
            // AVAudioEngine taps and the CGEventTap C callback are not expressible
            // under strict concurrency; the pure core stays in Swift 6 mode.
            swiftSettings: [.swiftLanguageMode(.v5)]
        ),
        .executableTarget(name: "FnPost"),
        .executableTarget(name: "Disclaim"),
        .executableTarget(name: "VoiceCalibrate", dependencies: [.product(name: "FluidAudio", package: "FluidAudio")]),
        .testTarget(name: "VoiceHelperCoreTests", dependencies: ["VoiceHelperCore"]),
        .testTarget(name: "VoiceHelperTests", dependencies: ["VoiceHelper"], swiftSettings: [.swiftLanguageMode(.v5)]),
        .testTarget(name: "VoiceCalibrateTests", dependencies: ["VoiceCalibrate"]),
    ]
)
