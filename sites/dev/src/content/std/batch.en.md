### Arrays as data

`std:batch` collects consecutive items into JSON arrays of exactly `size` items and emits each array as **one item**. When the input ends, the items still pending are emitted as a final, shorter array; an empty array is never emitted. There is no time limit: a group leaves when it is full or the input is over.

After this pipe the arrays *are* the records. Every later pipe sees them, a filter after it filters arrays, and [`std:unbatch`](/std/unbatch/) turns them back into single items.

### Four things called “batch”

The specification keeps them apart, and so should a pipeline:

- **`std:batch` arrays** — data. Visible to every later pipe, exactly `size` long, no meaning attached to where one ends.
- **[Batch mode](/concepts/batch/)** — a pipe *declares* in its manifest that its implementation receives its input in slices. The stream between nodes still carries single items; the slicing is a private matter between the runner and that one pipe. No standard pipe declares it.
- **Transport batches** — how a runner moves items between nodes internally. Invisible, and never a boundary.
- **Windows** — groups with a meaning (“the last 5 readings”). Those are frames on a `windows` port, made by [`std:window`](/std/window/).

The specification's advice: prefer batch mode when a pipe wants to make one call for many items; use `std:batch` when the arrays themselves are the data.
