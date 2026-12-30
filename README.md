# InstaPacking

A local photo editor for fitting a collection into a fixed rectangle. Start with numbered frames, give selected memories extra space, then assign photos. The default project is a 1080 × 1920 story with 74 frames.

## Design contract

The editor owns images and undo history. A worker searches geometry only. A separate check guards final output. Solver scores describe candidates found within a budget and carry no optimality guarantee. Preserve a valid starting arrangement when experiments fail. Never silently move a locked frame or export an invalid overlap.
