import * as assert from 'assert';
import { mock } from 'node:test';

import * as vscode from 'vscode';


import { AngelscriptClangDocumentFormattingEditProvider } from '../formatter';
import * as utils from '../utils';

suite('Apply Formatting', () => {
    const currentDir = vscode.Uri.file(__dirname);
    const formattedFilepath = vscode.Uri.joinPath(currentDir, "..", "..", "test", "fixture", "fixture-formatted.as");
    const unformattedFilepath = vscode.Uri.joinPath(currentDir, "..", "..", "test", "fixture", "fixture-unformatted.as");

    let extensionContext: any
    let document: vscode.TextDocument
    let expectedFormattedText: string

    setup(async () => {
        const extension = vscode.extensions.getExtension("Hazelight.unreal-angelscript-clang-format");
        if (!extension)
            throw new Error("Extension not found");
        extensionContext = {
            extensionUri: extension.extensionUri,
        }

        document = await vscode.workspace.openTextDocument(unformattedFilepath);

        const formattedDocument = await vscode.workspace.openTextDocument(formattedFilepath);
        expectedFormattedText = formattedDocument.getText();
    });

    teardown(() => {
    });

    async function formatWithLimit(source: string, breakStringLiterals: boolean) {
        const style = mock.method(utils, 'getClangStyle', () =>
            '{BasedOnStyle: LLVM, IndentWidth: 4, ColumnLimit: 60, BreakStringLiterals: ' + breakStringLiterals + '}');
        try {
            const doc = await vscode.workspace.openTextDocument({ content: source });
            const provider = new AngelscriptClangDocumentFormattingEditProvider(extensionContext);
            const edits = await provider.provideDocumentFormattingEdits(doc, {
                insertSpaces: true, tabSize: 4,
            }, null as any);
            if (edits.length > 0) {
                const workspaceEdit = new vscode.WorkspaceEdit();
                workspaceEdit.set(doc.uri, edits);
                assert.ok(await vscode.workspace.applyEdit(workspaceEdit));
            }
            return doc.getText().replace(/\r\n/g, '\n');
        } finally {
            style.mock.restore();
        }
    }

    test('Wrap before f-strings and FNames without separating their prefixes', async () => {
        const source = [
            'void TestFormat() {',
            '    // Non-ASCII text before the edits: café',
            '    Warning(f"Failed to load item {ItemId} from inventory.");',
            '    SelectItem(n"Example_Inventory_Consumable_HealthPotion");',
            '}',
            '',
        ].join('\n');
        const expected = source.replace('Warning(f"', 'Warning(\n        f"')
            .replace('SelectItem(n"', 'SelectItem(\n        n"');
        assert.strictEqual(await formatWithLimit(source, false), expected);
    });

    test('Keep long f-strings intact when string splitting is enabled', async () => {
        const literal = 'f"Failed to load item {ItemId} from inventory. Check the item name and try again."';
        const source = 'void Test() {\n    Warning(' + literal + ');\n}\n';
        assert.strictEqual(await formatWithLimit(source, true), source);
    });

    test('Format Fixtures', async function () {
        const formattingProvider = new AngelscriptClangDocumentFormattingEditProvider(extensionContext);

        const edits = await formattingProvider.provideDocumentFormattingEdits(document, {
            "insertSpaces": true,
            "tabSize": 4,
        }, null as any);

        // Apply the edits
        const workspaceEdit = new vscode.WorkspaceEdit();
        workspaceEdit.set(document.uri, edits);
        await vscode.workspace.applyEdit(workspaceEdit);

        const formattedText = document.getText();
        assert.strictEqual(formattedText, expectedFormattedText, "Formatted text does not match expected text");
    });
});
