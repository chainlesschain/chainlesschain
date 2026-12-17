package com.chainlesschain.ide.uitest;

/** Keep the transient model popup inside one EDT task, rooted at its button. */
final class ModelMenuScripts {
    private ModelMenuScripts() {}

    private static final String STATE = "cc.uiTest.modelMenu";

    static String state() {
        return "String(component.getClientProperty('" + STATE + "'));";
    }

    static String activateFirst() {
        return """
                (function(button, key) {
                  if (!javax.swing.SwingUtilities.isEventDispatchThread())
                    throw new Error('Model menu activation requires EDT');
                  if (button.getClientProperty(key) != null)
                    throw new Error('Model menu activation already pending');
                  button.putClientProperty(key, 'pending');
                  // The action opens a modal form. Defer the entire interaction,
                  // never a reference to a popup from an earlier Robot request.
                  com.intellij.openapi.application.ApplicationManager.getApplication()
                    .invokeLater(new java.lang.Runnable({run:function() {
                      try {
                        if (!button.isShowing() || !button.isEnabled()
                            || String(button.getAccessibleContext().getAccessibleName()) !== 'Configure language model')
                          throw new Error('Model button is unavailable');
                        button.doClick();
                        var path = javax.swing.MenuSelectionManager.defaultManager().getSelectedPath();
                        var menu = null;
                        for (var i = 0; i < path.length; i++) {
                          if (!(path[i] instanceof javax.swing.JPopupMenu)) continue;
                          if (menu != null) throw new Error('Ambiguous model menu');
                          menu = path[i];
                        }
                        if (menu == null || !menu.isShowing() || menu.getComponentCount() === 0)
                          throw new Error('Model menu is not showing');
                        if (!button.equals(menu.getInvoker())) throw new Error('Wrong model menu invoker');
                        var item = menu.getComponent(0);
                        if (!(item instanceof javax.swing.JMenuItem) || !item.isShowing() || !item.isEnabled())
                          throw new Error('Model menu item is missing or disabled');
                        var action = item.getActionMap().get('doClick');
                        if (action == null || !action.isEnabled()) throw new Error('Missing native menu action');
                        // Raw JMenuItem.doClick() would leave the menu under the dialog.
                        button.putClientProperty(key, 'dispatching');
                        action.actionPerformed(new java.awt.event.ActionEvent(item,
                          java.awt.event.ActionEvent.ACTION_PERFORMED, item.getActionCommand()));
                        button.putClientProperty(key, null);
                      } catch (failure) {
                        button.putClientProperty(key, 'failed:'+String(failure));
                        throw failure;
                      }
                    }}));
                })(component, '%s');
                """.formatted(STATE);
    }
}
