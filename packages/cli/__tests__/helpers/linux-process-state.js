import fs from "node:fs";

// A test observation only. It cannot release the broker's ownership.
export function executing(pid) {
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    return !["Z", "X"].includes(stat.slice(stat.lastIndexOf(")") + 2)[0]);
  } catch (error) {
    // A process can disappear before open (ENOENT) or during read (ESRCH).
    if (error.code === "ENOENT" || error.code === "ESRCH") return false;
    throw error;
  }
}
