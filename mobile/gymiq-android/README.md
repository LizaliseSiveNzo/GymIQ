# GymIQ for Android

The direct distribution package is za.co.gymiq.unified. Build using JDK 21, SDK 36 and ./gradlew :app:testReleaseUnitTest :app:assembleRelease. Sign the unsigned release with the existing production key using Android build-tools apksigner. Never use a debug key or commit signing credentials. Publish the verified binary in web/public/downloads and update the version, size and digest in the web installer.

Health Connect is optional. Only the production main frame can request readings. Connecting requires native confirmation. Consent for future refreshes is tied to one account on this device. The pilot has a separate package and signature.
