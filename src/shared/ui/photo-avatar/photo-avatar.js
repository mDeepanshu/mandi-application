import React, { useState } from "react";
import { Avatar, ButtonBase, Dialog, IconButton, Stack, Typography } from "@mui/material";
import { Close } from "@mui/icons-material";
import { initialsOf } from "../../utils/compress-image";

// Photos are stored as 256x256 JPEGs, so the preview stays near that size rather than blowing up blurry
const PREVIEW_SIZE = "min(320px, 80vw)";

/**
 * Party avatar that opens a larger preview when clicked. Without a photo it shows initials and isn't clickable.
 *  - src: photo URL (or data URL for a just-picked photo)
 *  - name: used for the initials, alt text and the preview's caption
 *  - size / fontSize: avatar size in px
 *  - lazy: load the photo only when the avatar scrolls into view (for long tables)
 */
const PhotoAvatar = ({ src, name, size = 36, fontSize = 14, lazy = false }) => {
  const [previewOpen, setPreviewOpen] = useState(false);

  const avatar = (
    <Avatar src={src || undefined} alt={name || "Party photo"} imgProps={lazy ? { loading: "lazy" } : undefined} sx={{ width: size, height: size, fontSize }}>
      {initialsOf(name)}
    </Avatar>
  );

  if (!src) return avatar;

  return (
    <>
      <ButtonBase aria-label={`View photo of ${name || "party"}`} title="View photo" onClick={() => setPreviewOpen(true)} sx={{ borderRadius: "50%" }}>
        {avatar}
      </ButtonBase>

      <Dialog open={previewOpen} onClose={() => setPreviewOpen(false)} maxWidth={false}>
        <Stack direction="row" alignItems="center" gap={1} sx={{ pl: 2, pr: 0.5, py: 0.5, maxWidth: PREVIEW_SIZE }}>
          <Typography variant="subtitle1" fontWeight={600} noWrap sx={{ flex: 1 }}>
            {name || "Party photo"}
          </Typography>
          <IconButton aria-label="close" onClick={() => setPreviewOpen(false)}>
            <Close />
          </IconButton>
        </Stack>
        <img src={src} alt={name || "Party photo"} style={{ display: "block", width: PREVIEW_SIZE, height: PREVIEW_SIZE, objectFit: "cover" }} />
      </Dialog>
    </>
  );
};

export default PhotoAvatar;
