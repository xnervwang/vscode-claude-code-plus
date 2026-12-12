# Images in replies

Claude Code's panel shows the images in Claude's replies.

![A chart Claude drew, shown in its reply](../images/shots/images-in-replies.png)

## View an image in a reply

Replies display PNG, JPEG, GIF, WebP and SVG files up to 8 MB when Claude gives an absolute path or `file://` address. These images and `data:` images appear at up to 640 by 480 pixels. If an image appears smaller than its original size, click it to see it as large as the panel allows. An image at a web address stays a link. Claude Code Plus tells Claude to save images in the conversation's own folder and to download web images there before including them in a reply.

## Turn images off

With `claudeCodePlus.show.replyImages` off, Claude gets no image instructions, and the panel shows only the image's text and path. If Claude already received the instructions in a conversation, it gets a one-time update saying that the panel no longer shows images.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `claudeCodePlus.show.replyImages` | on | Draws images in replies and tells Claude how to give one |

## See also

- [Token costs](token-costs.md#added-now-and-then): what the image instructions cost
