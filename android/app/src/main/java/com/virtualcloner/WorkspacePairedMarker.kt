package com.virtualcloner

import android.app.Activity
import android.os.Bundle

/** Never shown. Its enabled state in the work profile means "paired" (see WorkspaceLink.MARKER). */
class WorkspacePairedMarker : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    finish()
  }
}
