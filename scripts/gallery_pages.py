"""Conservative cleanup shared by gallery generation and manifest repair."""

from pathlib import Path


def deduplicate_consecutive_pages(pages, *, resolve_path=lambda page: page[0]):
    """Keep page order, dropping only adjacent byte-identical image files.

    Page records are returned unchanged. A cover or other image repeated later
    in a document is kept; visually similar but differently encoded images are
    also kept. ``resolve_path`` supports repository-relative manifest records
    as well as the absolute paths returned by the PDF renderer.
    """
    result = []
    previous_bytes = None
    for page in pages:
        image_bytes = Path(resolve_path(page)).read_bytes()
        if image_bytes != previous_bytes:
            result.append(page)
        previous_bytes = image_bytes
    return result
