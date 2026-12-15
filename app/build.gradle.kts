plugins {
    id("com.android.application")
}

android {
    namespace = "com.parlourdiary.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.parlourdiary.app"
        minSdk = 24
        targetSdk = 36
        versionCode = 3
        versionName = "1.2"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Signed with the debug key so the APK installs directly on Mom's phone.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Google code scanner: camera barcode scanning without asking for camera permission.
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
}
