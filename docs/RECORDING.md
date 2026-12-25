# Recording Demos for Knutpunkt

This guide explains how to create demo recordings for the project documentation.

## Prerequisites

### For Terminal Recordings (Agent Demo)

Install asciinema and agg:
```bash
brew install asciinema agg
```

### For Browser Recordings (UI Demo)

Install Kap (macOS):
```bash
brew install --cask kap
```

Or use an alternative:
- **Windows**: [ScreenToGif](https://www.screentogif.com/)
- **Linux**: [Peek](https://github.com/phw/peek)
- **Cross-platform**: [OBS Studio](https://obsproject.com/)

## Recording the Agent Demo

The agent demo shows Claude Code working with the board through the `knutpunkt` skill.
Install the skill first; see [skills/README.md](../skills/README.md).

```bash
# 1. Start a board for the project
./start.sh ./tasks --project-path="$PWD"

# 2. Start recording, in another terminal in the same project
asciinema rec demo-agent.cast

# 3. In the recording, demonstrate:
#    - Launch Claude Code
#    - List tasks
#    - Claim a task
#    - Create a task
#    - Exit Claude Code

# 4. Stop recording (Ctrl+D or exit)

# 5. Convert to GIF
agg demo-agent.cast docs/images/demo-agent.gif
```

## Recording the Browser UI Demo

### Preparation

1. **Start the application**:
   ```bash
   ./start.sh
   ```

2. **Open browser** at http://127.0.0.1:8080

3. **Prepare sample tasks**:
   - Have 2-3 tasks in each column
   - Use realistic task names
   - Set different priorities and categories

4. **Clean up the UI**:
   - Close browser dev tools
   - Hide bookmarks bar (Cmd+Shift+B)
   - Zoom to 100%
   - Use a clean browser profile (no extensions visible)

### Recording Flow

Record these separate GIFs (keep each under 30 seconds):

#### 1. Creating a Task (`demo-create-task.gif`)
- Click the + button
- Fill in title: "Add user authentication"
- Write description in Markdown
- Set priority to "high"
- Add category "feature"
- Click "Create Task"
- Show task appears in Planned column

#### 2. Drag and Drop (`demo-drag-drop.gif`)
- Grab a task from Planned
- Drag to Ongoing
- Show smooth animation
- Drag another task within same column to reorder
- Show the order changes

#### 3. Editing with Markdown (`demo-markdown-editor.gif`)
- Click edit on a task
- Show the Markdown editor
- Add some formatting (headers, lists, checkboxes)
- Show live preview
- Save changes

#### 4. VIM Mode (Optional) (`demo-vim-mode.gif`)
- Open settings
- Enable VIM mode
- Edit a task
- Show VIM mode indicator
- Demonstrate INSERT and NORMAL modes
- Save and close

### Recording Settings (Kap)

- **FPS**: 30
- **Resolution**: 1280x720 or 1920x1080
- **Format**: GIF
- **Quality**: High (but optimize for file size)
- **Highlight clicks**: Optional (can help viewers follow along)

### Post-Processing

**Optimize GIF size**:
```bash
# Using gifsicle
brew install gifsicle
gifsicle -O3 --colors 256 -o optimized.gif original.gif

# Using ImageMagick
brew install imagemagick
convert original.gif -fuzz 10% -layers Optimize optimized.gif
```

**Target file sizes**:
- Each GIF should be under 5MB for fast loading
- Aim for 2-3MB if possible
- Use lower FPS (15-20) if needed to reduce size

## Adding to README

Once you have the GIFs, add them to the README:

```markdown
## Demo

### Browser UI

**Creating and managing tasks**
![Creating a task](docs/images/demo-create-task.gif)

**Drag and drop**
![Drag and drop between columns](docs/images/demo-drag-drop.gif)

**Markdown editing**
![Built-in Markdown editor](docs/images/demo-markdown-editor.gif)

### Agent Integration

**Working with tasks via Claude Code**
![Agent interaction](docs/images/demo-agent.gif)
```

## Tips for Great Recordings

1. **Slow down**: Move cursor deliberately, pause briefly after actions
2. **Be clean**: Hide desktop clutter, use a plain wallpaper
3. **Focus**: Show only what's necessary, crop tight
4. **Consistency**: Use same theme/settings for all recordings
5. **Test**: Record a practice run first
6. **Retry**: Don't hesitate to re-record if something goes wrong

## Troubleshooting

### Kap Issues

**GIF too large**:
- Lower FPS to 15-20
- Reduce resolution
- Trim unnecessary frames
- Use built-in optimization

**Choppy recording**:
- Close other applications
- Increase FPS to 30
- Record smaller area

## File Locations

After recording, ensure files are in:
```
docs/images/
├── demo-agent.gif        # Agent/terminal demo
├── demo-create-task.gif  # Creating a task
├── demo-drag-drop.gif    # Drag and drop
└── demo-markdown-editor.gif  # Markdown editing
```
