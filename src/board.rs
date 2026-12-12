use std::collections::BTreeMap;

use eframe::egui::{Pos2, Rect, Vec2, pos2, vec2};
use serde::{Deserialize, Serialize};

const MIN_ZOOM: f32 = 0.1;
const MAX_ZOOM: f32 = 2.0;

#[derive(Clone, Copy, Deserialize, Serialize)]
pub struct Frame {
    pub x: f32,
    pub y: f32,
    pub width: f32,
    pub height: f32,
}

impl Frame {
    pub fn new(position: Pos2, size: Vec2) -> Self {
        Self {
            x: position.x,
            y: position.y,
            width: size.x,
            height: size.y,
        }
    }

    fn rect(self) -> Rect {
        Rect::from_min_size(pos2(self.x, self.y), vec2(self.width, self.height))
    }

    fn valid(self) -> bool {
        self.rect().is_finite() && self.width >= 160.0 && self.height >= 96.0
    }

    pub fn move_by(&mut self, delta: Vec2) {
        self.x = (self.x + delta.x).clamp(-1.0e8, 1.0e8);
        self.y = (self.y + delta.y).clamp(-1.0e8, 1.0e8);
    }

    pub fn resize_by(&mut self, delta: Vec2) {
        self.width = (self.width + delta.x).clamp(160.0, 4096.0);
        self.height = (self.height + delta.y).clamp(96.0, 4096.0);
    }
}

#[derive(Deserialize, Serialize)]
struct Note {
    frame: Frame,
    text: String,
    #[serde(default)]
    markdown: bool,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Hash, Deserialize, Serialize)]
pub enum Item {
    Pane(u64),
    Note(u64),
}

#[derive(Deserialize, Serialize)]
pub struct Board {
    panes: BTreeMap<u64, Frame>,
    notes: BTreeMap<u64, Note>,
    order: Vec<Item>,
    offset: [f32; 2],
    pub zoom: f32,
    #[serde(skip)]
    pub shown: bool,
    #[serde(skip)]
    pub reveal: Option<u64>,
    #[serde(skip)]
    pub editing_note: Option<u64>,
}

impl Default for Board {
    fn default() -> Self {
        Self {
            panes: BTreeMap::new(),
            notes: BTreeMap::new(),
            order: Vec::new(),
            offset: [0.0, 0.0],
            zoom: 1.0,
            shown: false,
            reveal: None,
            editing_note: None,
        }
    }
}

impl Board {
    pub fn parse(json: &str) -> Option<Self> {
        let board: Self = serde_json::from_str(json).ok()?;
        ((MIN_ZOOM..=MAX_ZOOM).contains(&board.zoom)
            && board.offset.iter().all(|value| value.is_finite())
            && board.order.len() == board.panes.len() + board.notes.len()
            && board
                .order
                .iter()
                .copied()
                .collect::<std::collections::HashSet<_>>()
                .len()
                == board.order.len()
            && board
                .order
                .iter()
                .all(|&item| board.frame(item).is_some_and(Frame::valid)))
        .then_some(board)
    }

    pub fn serialise(&self) -> String {
        serde_json::to_string(self).expect("board serialises to JSON")
    }

    pub fn retain_panes(&mut self, alive: &[u64]) {
        self.panes.retain(|id, _| alive.contains(id));
        self.order.retain(|item| match item {
            Item::Pane(id) => self.panes.contains_key(id),
            Item::Note(_) => true,
        });
    }

    pub fn place_pane(&mut self, id: u64, area: Rect, incoming: bool) -> bool {
        if self.panes.contains_key(&id) {
            return false;
        }
        let count = self.panes.len();
        let size = vec2(520.0, 310.0);
        let position = if incoming {
            self.board_point(area, area.center()) - size * 0.5
        } else {
            pos2(
                20.0 + (count % 2) as f32 * 540.0,
                20.0 + (count / 2) as f32 * 330.0,
            )
        };
        let position = self.free_position(position, size);
        self.panes.insert(id, Frame::new(position, size));
        self.order.push(Item::Pane(id));
        true
    }

    fn free_position(&self, mut position: Pos2, size: Vec2) -> Pos2 {
        while let Some(blocker) = self
            .order
            .iter()
            .filter_map(|&item| self.frame(item))
            .map(Frame::rect)
            .filter(|rect| rect.intersects(Rect::from_min_size(position, size)))
            .max_by(|a, b| a.max.x.total_cmp(&b.max.x))
        {
            position.x = blocker.max.x + 20.0;
        }
        position
    }

    pub fn add_note(&mut self, area: Rect) -> u64 {
        let id = self.notes.last_key_value().map_or(1, |(id, _)| id + 1);
        let size = vec2(280.0, 160.0);
        let position = self.free_position(self.board_point(area, area.center()) - size * 0.5, size);
        self.notes.insert(
            id,
            Note {
                frame: Frame::new(position, size),
                text: String::new(),
                markdown: true,
            },
        );
        self.order.push(Item::Note(id));
        self.editing_note = Some(id);
        id
    }

    pub fn delete_note(&mut self, id: u64) {
        self.notes.remove(&id);
        if self.editing_note == Some(id) {
            self.editing_note = None;
        }
        self.order.retain(|item| *item != Item::Note(id));
    }

    pub fn items(&self) -> Vec<Item> {
        self.order.clone()
    }

    pub fn raise(&mut self, item: Item) {
        self.order.retain(|other| *other != item);
        self.order.push(item);
    }

    pub fn frame(&self, item: Item) -> Option<Frame> {
        match item {
            Item::Pane(id) => self.panes.get(&id).copied(),
            Item::Note(id) => self.notes.get(&id).map(|note| note.frame),
        }
    }

    pub fn frame_mut(&mut self, item: Item) -> &mut Frame {
        match item {
            Item::Pane(id) => self.panes.get_mut(&id).unwrap(),
            Item::Note(id) => &mut self.notes.get_mut(&id).unwrap().frame,
        }
    }

    pub fn note_text(&mut self, id: u64) -> &mut String {
        &mut self.notes.get_mut(&id).unwrap().text
    }

    pub fn edit_note(&mut self, id: u64) {
        let note = self.notes.get_mut(&id).unwrap();
        if !note.markdown {
            note.text = note
                .text
                .chars()
                .flat_map(|ch| {
                    let escape = matches!(
                        ch,
                        '\\' | '*'
                            | '_'
                            | '~'
                            | '#'
                            | '>'
                            | '<'
                            | '['
                            | ']'
                            | '!'
                            | '`'
                            | '-'
                            | '+'
                            | '.'
                            | '|'
                            | '&'
                    );
                    escape
                        .then_some('\\')
                        .into_iter()
                        .chain(std::iter::once(ch))
                })
                .collect();
            note.markdown = true;
        }
        self.editing_note = Some(id);
    }

    pub fn note_preview(&self, id: u64) -> (&str, bool) {
        let note = &self.notes[&id];
        (&note.text, note.markdown)
    }

    fn board_point(&self, area: Rect, point: Pos2) -> Pos2 {
        ((point - area.min - Vec2::from(self.offset)) / self.zoom).to_pos2()
    }

    pub fn screen_rect(&self, area: Rect, frame: Frame) -> Rect {
        let rect = frame.rect();
        let origin = area.min + Vec2::from(self.offset);
        Rect::from_min_size(
            origin + rect.min.to_vec2() * self.zoom,
            rect.size() * self.zoom,
        )
    }

    pub fn pan(&mut self, delta: Vec2) {
        self.offset = (Vec2::from(self.offset) + delta).into();
    }

    pub fn zoom_at(&mut self, area: Rect, point: Pos2, factor: f32) {
        let anchor = self.board_point(area, point);
        self.zoom = (self.zoom * factor).clamp(MIN_ZOOM, MAX_ZOOM);
        self.offset = (point - area.min - anchor.to_vec2() * self.zoom).into();
    }

    pub fn fit(&mut self, area: Rect) {
        let bounds = self
            .order
            .iter()
            .filter_map(|&item| self.frame(item))
            .map(Frame::rect)
            .reduce(Rect::union);
        let Some(bounds) = bounds else {
            self.zoom = 1.0;
            self.offset = [0.0, 0.0];
            return;
        };
        let available = (area.size() - vec2(40.0, 40.0)).max(vec2(1.0, 1.0));
        self.zoom = (available / bounds.size()).min_elem().clamp(MIN_ZOOM, 1.0);
        self.offset = (area.size() * 0.5 - bounds.center().to_vec2() * self.zoom).into();
    }

    pub fn reveal_item(&mut self, item: Item, area: Rect) {
        let Some(frame) = self.frame(item) else {
            return;
        };
        let rect = self.screen_rect(area, frame);
        if !area.contains_rect(rect) {
            let fit = (area.size() / rect.size()).min_elem().min(1.0);
            self.zoom_at(area, rect.center(), fit);
            self.pan(area.center() - rect.center());
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn viewport() -> Rect {
        Rect::from_min_size(pos2(40.0, 60.0), vec2(800.0, 600.0))
    }

    #[test]
    fn closing_a_tab_keeps_the_surviving_instances_and_drops_reused_ids() {
        let area = viewport();
        let mut board = Board::default();
        for id in [1, 2, 3] {
            board.place_pane(id, area, false);
        }
        board.frame_mut(Item::Pane(3)).move_by(vec2(700.0, 100.0));
        let surviving = board.frame(Item::Pane(3)).unwrap().rect();
        let old_position = board.frame(Item::Pane(1)).unwrap().rect();
        let mut restored = Board::parse(&board.serialise()).unwrap();
        restored.retain_panes(&[2, 3]);
        assert_eq!(restored.frame(Item::Pane(3)).unwrap().rect(), surviving);
        assert!(restored.frame(Item::Pane(1)).is_none());
        restored.place_pane(1, area, true);
        assert_ne!(restored.frame(Item::Pane(1)).unwrap().rect(), old_position);
    }

    #[test]
    fn camera_preserves_geometry_and_fits_items_after_panning_away() {
        let area = viewport();
        let mut board = Board::default();
        board.place_pane(1, area, false);
        let note = board.add_note(area);
        board
            .frame_mut(Item::Note(note))
            .move_by(vec2(-750.0, 200.0));
        let frame = board.frame(Item::Pane(1)).unwrap();
        let anchor = board.screen_rect(area, frame).center();
        board.zoom_at(area, anchor, 1.5);
        assert_eq!(board.screen_rect(area, frame).center(), anchor);
        board.pan(vec2(1500.0, 2000.0));
        board.fit(area);
        for item in board.items() {
            assert!(area.contains_rect(board.screen_rect(area, board.frame(item).unwrap())));
        }
        assert_eq!(board.frame(Item::Pane(1)).unwrap().rect(), frame.rect());
    }

    #[test]
    fn notes_survive_clean_slate_and_keep_multiline_text() {
        let mut board = Board::default();
        let area = viewport();
        board.place_pane(1, area, false);
        let id = board.add_note(area);
        *board.note_text(id) = "first line\nsecond=line".into();
        let note = board.frame(Item::Note(id)).unwrap().rect();
        let mut restored = Board::parse(&board.serialise()).unwrap();
        restored.retain_panes(&[]);
        assert_eq!(restored.items(), vec![Item::Note(id)]);
        assert_eq!(restored.note_text(id), "first line\nsecond=line");
        assert_eq!(restored.frame(Item::Note(id)).unwrap().rect(), note);
        restored.delete_note(id);
        assert!(
            Board::parse(&restored.serialise())
                .unwrap()
                .items()
                .is_empty()
        );
    }
}
